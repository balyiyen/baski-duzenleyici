use base64::Engine;
use serde::{Deserialize, Serialize};

#[cfg(desktop)]
use sha2::{Digest, Sha256};
#[cfg(desktop)]
use std::path::{Path, PathBuf};
#[cfg(desktop)]
use std::time::Duration;
#[cfg(target_os = "android")]
use tauri::Manager;

#[cfg(desktop)]
const UPDATE_API: &str = "https://api.github.com/repos/balyiyen/baski-duzenleyici/releases/latest";
#[cfg(any(desktop, target_os = "android"))]
const RELEASE_PAGE: &str = "https://github.com/balyiyen/baski-duzenleyici/releases/latest";
#[cfg(any(desktop, target_os = "android"))]
const ASSET_PREFIX: &str = "https://github.com/balyiyen/baski-duzenleyici/releases/download/";

/// Konsol penceresi açmadan komut çalıştırır (Windows).
#[cfg(windows)]
fn hidden_command(program: &str) -> std::process::Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut cmd = std::process::Command::new(program);
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

/// WebView2 çalışma zamanı yoksa Microsoft'un resmi bootstrapper'ını indirip
/// sessizce kurar. Windows 10/11'de normalde zaten kurulu olduğu için bu adım
/// çoğu makinede anında geçilir.
#[cfg(windows)]
fn ensure_webview2() {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    const CLIENT: &str = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
    let paths = [
        (HKEY_LOCAL_MACHINE, format!("SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{CLIENT}")),
        (HKEY_LOCAL_MACHINE, format!("SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\{CLIENT}")),
        (HKEY_CURRENT_USER, format!("SOFTWARE\\Microsoft\\EdgeUpdate\\Clients\\{CLIENT}")),
    ];
    let installed = paths.iter().any(|(root, path)| {
        RegKey::predef(*root)
            .open_subkey(path)
            .ok()
            .and_then(|k| k.get_value::<String, _>("pv").ok())
            .map(|v| !v.is_empty() && v != "0.0.0.0")
            .unwrap_or(false)
    });
    if installed {
        return;
    }
    let script = r#"$ErrorActionPreference='SilentlyContinue';
$out = Join-Path $env:TEMP 'MicrosoftEdgeWebview2Setup.exe';
try { Invoke-WebRequest -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $out -UseBasicParsing } catch {}
if (Test-Path $out) { Start-Process $out -ArgumentList '/silent','/install' -Wait }"#;
    let _ = hidden_command("powershell")
        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", script])
        .status();
}

/* ---------- Android köprüsü (Kotlin eklentisi) ---------- */

#[cfg(target_os = "android")]
struct AndroidBridge<R: tauri::Runtime>(tauri::plugin::PluginHandle<R>);

fn native_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("baski-native")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle = api.register_android_plugin(
                    "com.balyiyen.baskiduzenleyici",
                    "NativePlugin",
                )?;
                app.manage(AndroidBridge(handle));
            }
            #[cfg(not(target_os = "android"))]
            let _ = (app, api);
            Ok(())
        })
        .build()
}

/* ---------- PDF kaydetme ---------- */

fn sanitized_pdf_name(default_name: &str) -> String {
    let clean: String = default_name
        .chars()
        .map(|c| if matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') { '_' } else { c })
        .collect();
    if clean.to_lowercase().ends_with(".pdf") {
        clean
    } else {
        format!("{clean}.pdf")
    }
}

#[cfg(desktop)]
fn save_pdf_desktop(file_name: &str, base64_data: &str) -> Result<Option<String>, String> {
    let mut dialog = rfd::FileDialog::new()
        .set_title("PDF olarak kaydet")
        .add_filter("PDF", &["pdf"])
        .set_file_name(file_name);
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let downloads = std::path::Path::new(&profile).join("Downloads");
        if downloads.is_dir() {
            dialog = dialog.set_directory(&downloads);
        }
    }
    let Some(path) = dialog.save_file() else {
        return Ok(None);
    };
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(base64_data.as_bytes())
        .map_err(|e| format!("PDF verisi çözülemedi: {e}"))?;
    std::fs::write(&path, bytes).map_err(|e| format!("Dosya yazılamadı: {e}"))?;
    Ok(Some(path.to_string_lossy().to_string()))
}

#[cfg(target_os = "android")]
async fn save_pdf_mobile<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    file_name: &str,
    base64_data: &str,
) -> Result<Option<String>, String> {
    let handle = app.state::<AndroidBridge<R>>();
    let res: serde_json::Value = handle
        .inner()
        .0
        .run_mobile_plugin_async(
            "savePdf",
            serde_json::json!({
                "base64Data": base64_data,
                "defaultName": file_name,
            }),
        )
        .await
        .map_err(|e| format!("Kaydetme penceresi açılamadı: {e}"))?;
    let saved = res.get("saved").and_then(|v| v.as_bool()).unwrap_or(false);
    if saved {
        Ok(Some(
            res.get("path")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string(),
        ))
    } else {
        Ok(None)
    }
}

/// PDF baytlarını base64 olarak alır, kullanıcıya kaydetme penceresi gösterir
/// (masaüstünde "Farklı Kaydet", Android'de sistem belge kaydetme ekranı) ve
/// seçilen yere yazar. İptal edilirse `None` döner.
#[tauri::command]
async fn save_pdf<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    base64_data: String,
    default_name: String,
) -> Result<Option<String>, String> {
    let file_name = sanitized_pdf_name(&default_name);
    #[cfg(desktop)]
    {
        let _ = app;
        return save_pdf_desktop(&file_name, &base64_data);
    }
    #[cfg(target_os = "android")]
    {
        return save_pdf_mobile(&app, &file_name, &base64_data).await;
    }
}

/// Android'in sistem yazdırma ekranını (yazıcılar + "PDF olarak kaydet")
/// oluşturulan PDF ile açar.
#[tauri::command]
async fn print_pdf<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    base64_data: String,
    job_name: String,
) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        let handle = app.state::<AndroidBridge<R>>();
        let _: serde_json::Value = handle
            .inner()
            .0
            .run_mobile_plugin_async(
                "printPdf",
                serde_json::json!({
                    "base64Data": base64_data,
                    "jobName": job_name,
                }),
            )
            .await
            .map_err(|e| format!("Yazdırma ekranı açılamadı: {e}"))?;
        return Ok(());
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, base64_data, job_name);
        Err("Bu komut yalnızca Android'de kullanılır".to_string())
    }
}

/* ---------- TSPL etiket yazıcısı (RAW / TCP 9100) ---------- */

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PrinterEntry {
    name: String,
    is_default: bool,
    offline: bool,
}

#[cfg(windows)]
mod winspool {
    use super::PrinterEntry;
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;

    type Handle = isize;

    const PRINTER_ENUM_LOCAL: u32 = 0x0000_0002;
    const PRINTER_ENUM_CONNECTIONS: u32 = 0x0000_0004;
    const PRINTER_ATTRIBUTE_WORK_OFFLINE: u32 = 0x0000_0400;
    const PRINTER_STATUS_ERROR: u32 = 0x0000_0002;
    const PRINTER_STATUS_PAPER_JAM: u32 = 0x0000_0008;
    const PRINTER_STATUS_PAPER_OUT: u32 = 0x0000_0010;
    const PRINTER_STATUS_OFFLINE: u32 = 0x0000_0080;
    const PRINTER_STATUS_DOOR_OPEN: u32 = 0x0000_0400;
    const PRINTER_STATUS_NOT_AVAILABLE: u32 = 0x0000_1000;

    #[repr(C)]
    struct PrinterInfo4W {
        printer_name: *mut u16,
        server_name: *mut u16,
        attributes: u32,
    }

    #[repr(C)]
    struct PrinterInfo2W {
        server_name: *mut u16,
        printer_name: *mut u16,
        share_name: *mut u16,
        port_name: *mut u16,
        driver_name: *mut u16,
        comment: *mut u16,
        location: *mut u16,
        dev_mode: *mut c_void,
        sep_file: *mut u16,
        print_processor: *mut u16,
        data_type: *mut u16,
        parameters: *mut u16,
        security_descriptor: *mut c_void,
        attributes: u32,
        priority: u32,
        default_priority: u32,
        start_time: u32,
        until_time: u32,
        status: u32,
        jobs: u32,
        average_ppm: u32,
    }

    #[repr(C)]
    struct DocInfo1W {
        doc_name: *const u16,
        output_file: *const u16,
        data_type: *const u16,
    }

    #[link(name = "winspool")]
    extern "system" {
        fn EnumPrintersW(
            flags: u32,
            name: *const u16,
            level: u32,
            buf: *mut u8,
            cb_buf: u32,
            needed: *mut u32,
            returned: *mut u32,
        ) -> i32;
        fn GetDefaultPrinterW(buf: *mut u16, size: *mut u32) -> i32;
        fn OpenPrinterW(name: *const u16, handle: *mut Handle, defaults: *mut c_void) -> i32;
        fn ClosePrinter(handle: Handle) -> i32;
        fn GetPrinterW(handle: Handle, level: u32, buf: *mut u8, cb_buf: u32, needed: *mut u32) -> i32;
        fn StartDocPrinterW(handle: Handle, level: u32, doc_info: *const DocInfo1W) -> u32;
        fn EndDocPrinter(handle: Handle) -> i32;
        fn StartPagePrinter(handle: Handle) -> i32;
        fn EndPagePrinter(handle: Handle) -> i32;
        fn WritePrinter(handle: Handle, buf: *const c_void, count: u32, written: *mut u32) -> i32;
    }

    fn wide(s: &str) -> Vec<u16> {
        std::ffi::OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    unsafe fn wide_ptr_to_string(p: *const u16) -> String {
        if p.is_null() {
            return String::new();
        }
        let mut len = 0usize;
        while *p.add(len) != 0 {
            len += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(p, len))
    }

    /// Win32 yapıları işaretçi içerdiği için bayt tamponu yerine usize hizasında ayırır.
    fn aligned_buf(bytes: usize) -> Vec<usize> {
        let word = std::mem::size_of::<usize>();
        vec![0usize; ((bytes + word - 1) / word).max(1)]
    }

    fn default_printer() -> String {
        unsafe {
            let mut size: u32 = 0;
            GetDefaultPrinterW(ptr::null_mut(), &mut size);
            if size == 0 {
                return String::new();
            }
            let mut buf = vec![0u16; size as usize];
            if GetDefaultPrinterW(buf.as_mut_ptr(), &mut size) != 0 {
                wide_ptr_to_string(buf.as_ptr())
            } else {
                String::new()
            }
        }
    }

    fn offline_status(name: &str) -> bool {
        let wname = wide(name);
        unsafe {
            let mut handle: Handle = 0;
            if OpenPrinterW(wname.as_ptr(), &mut handle, ptr::null_mut()) == 0 {
                return false;
            }
            let mut needed: u32 = 0;
            GetPrinterW(handle, 2, ptr::null_mut(), 0, &mut needed);
            let mut offline = false;
            if needed > 0 {
                let mut buf = aligned_buf(needed as usize);
                if GetPrinterW(handle, 2, buf.as_mut_ptr() as *mut u8, needed, &mut needed) != 0 {
                    let info = &*(buf.as_ptr() as *const PrinterInfo2W);
                    // Dikkat: PRINTER_ATTRIBUTE_RAW_ONLY (0x1000) ile
                    // PRINTER_STATUS_NOT_AVAILABLE (0x1000) aynı bittir; maskeler ayrı uygulanmalı.
                    let bad_status = PRINTER_STATUS_ERROR
                        | PRINTER_STATUS_PAPER_JAM
                        | PRINTER_STATUS_PAPER_OUT
                        | PRINTER_STATUS_OFFLINE
                        | PRINTER_STATUS_DOOR_OPEN
                        | PRINTER_STATUS_NOT_AVAILABLE;
                    offline = (info.attributes & PRINTER_ATTRIBUTE_WORK_OFFLINE) != 0
                        || (info.status & bad_status) != 0;
                }
            }
            ClosePrinter(handle);
            offline
        }
    }

    pub fn list_printers() -> Vec<PrinterEntry> {
        let default = default_printer();
        let mut out = Vec::new();
        unsafe {
            let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
            let mut needed: u32 = 0;
            let mut returned: u32 = 0;
            EnumPrintersW(flags, ptr::null(), 4, ptr::null_mut(), 0, &mut needed, &mut returned);
            if needed == 0 {
                return out;
            }
            let mut buf = aligned_buf(needed as usize);
            if EnumPrintersW(flags, ptr::null(), 4, buf.as_mut_ptr() as *mut u8, needed, &mut needed, &mut returned) == 0 {
                return out;
            }
            let base = buf.as_ptr() as *const u8;
            for i in 0..returned as usize {
                let info = &*(base.add(i * std::mem::size_of::<PrinterInfo4W>()) as *const PrinterInfo4W);
                let name = wide_ptr_to_string(info.printer_name);
                if name.is_empty() {
                    continue;
                }
                let is_default = !default.is_empty() && name.eq_ignore_ascii_case(&default);
                let offline = offline_status(&name);
                out.push(PrinterEntry { name, is_default, offline });
            }
        }
        out.sort_by(|a, b| b.is_default.cmp(&a.is_default).then_with(|| a.name.cmp(&b.name)));
        out
    }

    pub fn raw_print(printer: &str, data: &[u8]) -> Result<(), String> {
        if data.is_empty() {
            return Err("Yazdırılacak veri boş".to_string());
        }
        if offline_status(printer) {
            return Err("Yazıcı çevrimdışı görünüyor; yazıcıyı açıp tekrar dene".to_string());
        }
        let wname = wide(printer);
        let doc_name = wide("Baski Duzenleyici");
        let data_type = wide("RAW");
        unsafe {
            let mut handle: Handle = 0;
            if OpenPrinterW(wname.as_ptr(), &mut handle, ptr::null_mut()) == 0 {
                return Err(format!("Yazıcı açılamadı: {}", std::io::Error::last_os_error()));
            }
            let doc = DocInfo1W {
                doc_name: doc_name.as_ptr(),
                output_file: ptr::null(),
                data_type: data_type.as_ptr(),
            };
            if StartDocPrinterW(handle, 1, &doc) == 0 {
                let err = std::io::Error::last_os_error();
                ClosePrinter(handle);
                return Err(format!("Yazdırma işi başlatılamadı: {err}"));
            }
            let mut result = Ok(());
            if StartPagePrinter(handle) == 0 {
                result = Err(format!("Yazdırma sayfası başlatılamadı: {}", std::io::Error::last_os_error()));
            }
            if result.is_ok() {
                let mut offset = 0usize;
                while offset < data.len() {
                    let chunk = (data.len() - offset).min(u32::MAX as usize) as u32;
                    let mut written: u32 = 0;
                    let ok = WritePrinter(
                        handle,
                        data.as_ptr().add(offset) as *const c_void,
                        chunk,
                        &mut written,
                    );
                    if ok == 0 || written == 0 {
                        result = Err(format!("Yazıcıya veri gönderilemedi: {}", std::io::Error::last_os_error()));
                        break;
                    }
                    offset += written as usize;
                }
                EndPagePrinter(handle);
            }
            EndDocPrinter(handle);
            ClosePrinter(handle);
            result
        }
    }
}

/// Windows'ta kurulu yazıcıları (varsayılan ve çevrimdışı bilgisiyle) listeler.
#[tauri::command]
fn list_printers() -> Vec<PrinterEntry> {
    #[cfg(windows)]
    {
        winspool::list_printers()
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

/// Ham TSPL baytlarını Windows yazıcı kuyruğuna RAW olarak gönderir.
#[tauri::command]
async fn tspl_raw_print(printer: String, data: String) -> Result<(), String> {
    let printer = printer.trim().to_string();
    if printer.is_empty() {
        return Err("Yazıcı seçilmedi".to_string());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|e| format!("TSPL verisi çözülemedi: {e}"))?;
    #[cfg(windows)]
    {
        return tauri::async_runtime::spawn_blocking(move || winspool::raw_print(&printer, &bytes))
            .await
            .map_err(|e| format!("Yazdırma görevi tamamlanamadı: {e}"))?;
    }
    #[cfg(not(windows))]
    {
        let _ = (printer, bytes);
        Err("USB üzerinden doğrudan yazdırma yalnızca Windows'ta destekleniyor; ağ bağlantısını kullan".to_string())
    }
}

/// Ham TSPL baytlarını TCP 9100 (p910nd / yazıcı sunucusu) üzerinden gönderir.
#[tauri::command]
async fn tspl_net_print(host: String, port: u16, data: String) -> Result<(), String> {
    let host = host.trim().to_string();
    if host.is_empty() {
        return Err("Yazıcı adresi boş".to_string());
    }
    if host.contains(char::is_whitespace) || host.contains('/') || host.contains('\\') {
        return Err("Geçersiz yazıcı adresi".to_string());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data.as_bytes())
        .map_err(|e| format!("TSPL verisi çözülemedi: {e}"))?;
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Write;
        use std::net::{Shutdown, TcpStream, ToSocketAddrs};
        use std::time::Duration;
        let addr = (host.as_str(), port)
            .to_socket_addrs()
            .map_err(|e| format!("Adres çözümlenemedi ({host}:{port}): {e}"))?
            .next()
            .ok_or_else(|| format!("Adres bulunamadı: {host}:{port}"))?;
        let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(5))
            .map_err(|e| format!("Yazıcıya bağlanılamadı ({host}:{port}): {e}"))?;
        let _ = stream.set_write_timeout(Some(Duration::from_secs(120)));
        stream
            .write_all(&bytes)
            .map_err(|e| format!("Yazıcıya veri gönderilemedi: {e}"))?;
        stream.flush().map_err(|e| format!("Veri gönderilemedi: {e}"))?;
        let _ = stream.shutdown(Shutdown::Write);
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("Yazdırma görevi tamamlanamadı: {e}"))?
}

/// Android'de dış bağlantıyı sistem tarayıcısında açar (Telegram, GitHub vb.).
#[tauri::command]
async fn open_url<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    url: String,
) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Yalnızca http(s) bağlantıları açılabilir".to_string());
    }
    #[cfg(target_os = "android")]
    {
        let handle = app.state::<AndroidBridge<R>>();
        let _: serde_json::Value = handle
            .inner()
            .0
            .run_mobile_plugin_async("openUrl", serde_json::json!({ "url": url }))
            .await
            .map_err(|e| format!("Bağlantı açılamadı: {e}"))?;
        return Ok(());
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, url);
        Err("Bu komut yalnızca Android'de kullanılır".to_string())
    }
}

#[tauri::command]
fn app_platform() -> &'static str {
    if cfg!(target_os = "android") {
        "android"
    } else {
        "desktop"
    }
}

/* ---------- uygulama içi güncelleme (masaüstü) ---------- */

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct UpdateInfo {
    current: String,
    latest: String,
    has_update: bool,
    url: Option<String>,
    digest: Option<String>,
    size: Option<u64>,
    release_url: String,
    notes: Option<String>,
}

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg(desktop)]
fn version_parts(v: &str) -> Vec<u64> {
    let s = v.trim().trim_start_matches(|c| c == 'v' || c == 'V');
    let core = s.split(|c| c == '-' || c == '+').next().unwrap_or(s);
    core.split('.').map(|p| p.parse::<u64>().unwrap_or(0)).collect()
}

#[cfg(desktop)]
fn is_newer(latest: &str, current: &str) -> bool {
    let a = version_parts(latest);
    let b = version_parts(current);
    let n = a.len().max(b.len());
    for i in 0..n {
        let x = a.get(i).copied().unwrap_or(0);
        let y = b.get(i).copied().unwrap_or(0);
        if x != y {
            return x > y;
        }
    }
    false
}

#[cfg(desktop)]
fn http_client(timeout_secs: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("Baski-Duzenleyici-Updater")
        .timeout(Duration::from_secs(timeout_secs))
        .connect_timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("HTTP istemcisi oluşturulamadı: {e}"))
}

#[cfg(desktop)]
fn is_pe(bytes: &[u8]) -> bool {
    bytes.len() >= 2 && &bytes[..2] == b"MZ"
}

#[cfg(desktop)]
fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let out = hasher.finalize();
    let mut s = String::with_capacity(out.len() * 2);
    for b in out {
        s.push_str(&format!("{b:02x}"));
    }
    s
}

#[cfg(desktop)]
fn exe_paths() -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let exe = std::env::current_exe().map_err(|e| format!("Uygulama yolu bulunamadı: {e}"))?;
    let name = exe
        .file_name()
        .ok_or("Uygulama adı bulunamadı")?
        .to_string_lossy()
        .to_string();
    let dir = exe.parent().ok_or("Uygulama klasörü bulunamadı")?.to_path_buf();
    let staged = dir.join(format!("{name}.update"));
    let old = dir.join(format!("{name}.old"));
    Ok((exe, staged, old))
}

/// GitHub'daki en son sürümü denetler ve güncelleme bilgisini döner.
#[cfg(desktop)]
#[tauri::command]
async fn check_update() -> Result<UpdateInfo, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let client = http_client(15)?;
    let res = client
        .get(UPDATE_API)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("GitHub'a ulaşılamadı: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("GitHub yanıtı: HTTP {}", res.status().as_u16()));
    }
    let json: serde_json::Value = res.json().await.map_err(|e| format!("Yanıt okunamadı: {e}"))?;
    let tag = json.get("tag_name").and_then(|v| v.as_str()).unwrap_or("").trim();
    let latest = tag.trim_start_matches(|c| c == 'v' || c == 'V').to_string();
    if latest.is_empty() {
        return Err("Sürüm bilgisi okunamadı".to_string());
    }
    let mut url = None;
    let mut digest = None;
    let mut size = None;
    if let Some(assets) = json.get("assets").and_then(|v| v.as_array()) {
        let tag_lower = tag.to_ascii_lowercase();
        let mut fallback = None;
        for a in assets {
            let Some(name) = a.get("name").and_then(|v| v.as_str()) else { continue };
            let lower = name.to_ascii_lowercase();
            // Sürüm etiketli ad (ör. Baski-Duzenleyici-vX.Y.Z.exe) tercih edilir;
            // eski sürümlerin beklediği adsız ad (Baski-Duzenleyici.exe) yedek kalır.
            if !(lower.starts_with("baski-duzenleyici") && lower.ends_with(".exe")) {
                continue;
            }
            let candidate = (
                a.get("browser_download_url").and_then(|v| v.as_str()).map(|s| s.to_string()),
                a.get("digest").and_then(|v| v.as_str()).map(|s| s.to_string()),
                a.get("size").and_then(|v| v.as_u64()),
            );
            if lower.contains(&tag_lower) {
                url = candidate.0;
                digest = candidate.1;
                size = candidate.2;
                break;
            }
            if fallback.is_none() {
                fallback = Some(candidate);
            }
        }
        if url.is_none() {
            if let Some((u, d, s)) = fallback {
                url = u;
                digest = d;
                size = s;
            }
        }
    }
    let has_update = is_newer(&latest, &current);
    Ok(UpdateInfo {
        current,
        latest,
        has_update,
        url,
        digest,
        size,
        release_url: json
            .get("html_url")
            .and_then(|v| v.as_str())
            .unwrap_or(RELEASE_PAGE)
            .to_string(),
        notes: json.get("body").and_then(|v| v.as_str()).map(|s| s.to_string()),
    })
}

/// Yeni exe'yi indirir, SHA-256 ve MZ başlığıyla doğrular, çalışan exe'nin
/// yanına `<exe>.update` olarak yazar. Değiştirme işlemi `apply_update`'te yapılır.
#[cfg(desktop)]
#[tauri::command]
async fn download_update(url: String, digest: String, version: Option<String>) -> Result<(), String> {
    let _ = version;
    if !url.starts_with(ASSET_PREFIX) {
        return Err("İndirme adresi beklenmeyen kaynaktan".to_string());
    }
    let expected = digest
        .strip_prefix("sha256:")
        .ok_or("Sürümde SHA-256 özeti yok")?
        .to_lowercase();
    if expected.len() != 64 || !expected.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("SHA-256 özeti geçersiz".to_string());
    }
    let (_exe, staged, _old) = exe_paths()?;
    if staged.exists() {
        let _ = std::fs::remove_file(&staged);
    }
    let client = http_client(180)?;
    let res = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("İndirme başlatılamadı: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("İndirme yanıtı: HTTP {}", res.status().as_u16()));
    }
    let bytes = res.bytes().await.map_err(|e| format!("İndirme tamamlanamadı: {e}"))?;
    if bytes.len() < 1_000_000 || !is_pe(&bytes) {
        return Err("İndirilen dosya geçerli bir uygulama değil".to_string());
    }
    if sha256_hex(&bytes) != expected {
        return Err("İndirilen dosyanın SHA-256 doğrulaması tutmadı".to_string());
    }
    std::fs::write(&staged, &bytes).map_err(|e| format!("Güncelleme yazılamadı: {e}"))?;
    // Diske yazıldıktan sonra geri okuyup doğrula (antivirüs silmiş olabilir).
    let written = std::fs::read(&staged).map_err(|e| format!("Güncelleme doğrulanamadı: {e}"))?;
    if written.len() < 1_000_000 || !is_pe(&written) || sha256_hex(&written) != expected {
        let _ = std::fs::remove_file(&staged);
        return Err("Güncelleme dosyası doğrulamadan geçemedi (antivirüs engellemiş olabilir)".to_string());
    }
    Ok(())
}

/// Çalışan exe'yi `.old` olarak yedekler, yeni exe'yi yerine koyar, yeni sürümü
/// başlatır ve bu süreci sonlandırır. Windows çalışan exe'yi silemez ama
/// aynı klasörde yeniden adlandırabilir.
#[cfg(desktop)]
#[tauri::command]
fn apply_update(version: Option<String>) -> Result<(), String> {
    let _ = version;
    let (exe, staged, old) = exe_paths()?;
    if !staged.is_file() {
        return Err("İndirilmiş güncelleme bulunamadı".to_string());
    }
    let bytes = std::fs::read(&staged).map_err(|e| format!("Güncelleme okunamadı: {e}"))?;
    if bytes.len() < 1_000_000 || !is_pe(&bytes) {
        return Err("Güncelleme dosyası geçersiz".to_string());
    }
    if old.exists() {
        std::fs::remove_file(&old).map_err(|e| format!("Önceki sürüm yedeği silinemedi: {e}"))?;
    }
    std::fs::rename(&exe, &old).map_err(|e| format!("Çalışan uygulama yedeklenemedi: {e}"))?;
    if let Err(e) = std::fs::rename(&staged, &exe) {
        let _ = std::fs::rename(&old, &exe);
        return Err(format!("Yeni sürüm yerleştirilemedi: {e}"));
    }
    // Eski süreç tamamen kapanana kadar kısa bir bekleme sonrası yeni sürümü
    // ayrı bir yardımcıyla başlat; böylece WebView2 aynı anda iki kez açılmaz.
    #[cfg(windows)]
    let spawn = {
        let exe_s = exe.to_string_lossy().replace('\'', "''");
        let dir_s = exe
            .parent()
            .unwrap_or_else(|| Path::new("."))
            .to_string_lossy()
            .replace('\'', "''");
        let script = format!(
            "Start-Sleep -Milliseconds 800; Start-Process -FilePath '{exe_s}' -ArgumentList '--updated' -WorkingDirectory '{dir_s}'"
        );
        hidden_command("powershell")
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
            .spawn()
    };
    #[cfg(not(windows))]
    let spawn = std::process::Command::new(&exe).arg("--updated").spawn();

    if let Err(e) = spawn {
        let _ = std::fs::remove_file(&exe);
        let _ = std::fs::rename(&old, &exe);
        return Err(format!("Yeni sürüm başlatılamadı: {e}"));
    }
    std::process::exit(0);
}

/// Açılışta önceki güncellemeden kalan `.old` / yarım `.update` dosyalarını temizler.
#[cfg(desktop)]
fn cleanup_old_update() {
    let Ok(exe) = std::env::current_exe() else { return };
    let Some(name) = exe.file_name().map(|n| n.to_string_lossy().to_string()) else { return };
    let Some(dir) = exe.parent().map(|d| d.to_path_buf()) else { return };
    let _ = std::fs::remove_file(dir.join(format!("{name}.update")));
    let old = dir.join(format!("{name}.old"));
    if old.exists() {
        std::thread::spawn(move || {
            for _ in 0..30 {
                if std::fs::remove_file(&old).is_ok() {
                    break;
                }
                std::thread::sleep(Duration::from_millis(500));
            }
        });
    }
}

/// Manuel indirme için GitHub sürümler sayfasını varsayılan tarayıcıda açar.
#[cfg(desktop)]
#[tauri::command]
fn open_release_page() -> Result<(), String> {
    #[cfg(windows)]
    {
        hidden_command("cmd")
            .args(["/C", "start", "", RELEASE_PAGE])
            .spawn()
            .map_err(|e| format!("Tarayıcı açılamadı: {e}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err("Bu özellik yalnızca Windows'ta destekleniyor".to_string())
    }
}

/* ---------- uygulama içi güncelleme (Android: APK indir + sistem kurulum ekranı) ---------- */

#[cfg(target_os = "android")]
async fn check_update_mobile<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<UpdateInfo, String> {
    let handle = app.state::<AndroidBridge<R>>();
    let res: serde_json::Value = handle
        .inner()
        .0
        .run_mobile_plugin_async("checkUpdate", serde_json::json!({}))
        .await
        .map_err(|e| format!("GitHub'a ulaşılamadı: {e}"))?;
    serde_json::from_value(res).map_err(|e| format!("Yanıt okunamadı: {e}"))
}

#[cfg(target_os = "android")]
async fn download_update_mobile<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    url: &str,
    digest: &str,
    version: Option<&str>,
) -> Result<(), String> {
    let version = version.ok_or("Sürüm bilgisi yok")?;
    if !url.starts_with(ASSET_PREFIX) || !digest.starts_with("sha256:") {
        return Err("İndirme adresi beklenmeyen kaynaktan".to_string());
    }
    let handle = app.state::<AndroidBridge<R>>();
    let _: serde_json::Value = handle
        .inner()
        .0
        .run_mobile_plugin_async(
            "downloadUpdate",
            serde_json::json!({ "url": url, "digest": digest, "version": version }),
        )
        .await
        .map_err(|e| format!("Güncelleme indirilemedi: {e}"))?;
    Ok(())
}

#[cfg(target_os = "android")]
async fn apply_update_mobile<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    version: Option<String>,
) -> Result<serde_json::Value, String> {
    let version = version.ok_or("Sürüm bilgisi yok")?;
    let handle = app.state::<AndroidBridge<R>>();
    handle
        .inner()
        .0
        .run_mobile_plugin_async("installUpdate", serde_json::json!({ "version": version }))
        .await
        .map_err(|e| format!("Kurulum ekranı açılamadı: {e}"))
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn install_permission<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<bool, String> {
    let handle = app.state::<AndroidBridge<R>>();
    let res: serde_json::Value = handle
        .inner()
        .0
        .run_mobile_plugin_async("installPermission", serde_json::json!({}))
        .await
        .map_err(|e| format!("Kurulum izni okunamadı: {e}"))?;
    Ok(res.get("granted").and_then(|v| v.as_bool()).unwrap_or(false))
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn check_update<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<UpdateInfo, String> {
    check_update_mobile(&app).await
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn download_update<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    url: String,
    digest: String,
    version: Option<String>,
) -> Result<(), String> {
    download_update_mobile(&app, &url, &digest, version.as_deref()).await
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn apply_update<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    version: Option<String>,
) -> Result<serde_json::Value, String> {
    apply_update_mobile(&app, version).await
}

#[cfg(target_os = "android")]
#[tauri::command]
async fn open_release_page<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<(), String> {
    let handle = app.state::<AndroidBridge<R>>();
    let _: serde_json::Value = handle
        .inner()
        .0
        .run_mobile_plugin_async("openUrl", serde_json::json!({ "url": RELEASE_PAGE }))
        .await
        .map_err(|e| format!("Tarayıcı açılamadı: {e}"))?;
    Ok(())
}

/* ---------- diğer mobil platformlarda güncelleme komutları yok ---------- */

#[cfg(all(mobile, not(target_os = "android")))]
#[tauri::command]
async fn check_update() -> Result<UpdateInfo, String> {
    Err("Güncelleme bu platformda desteklenmiyor".to_string())
}

#[cfg(all(mobile, not(target_os = "android")))]
#[tauri::command]
async fn download_update(_url: String, _digest: String, _version: Option<String>) -> Result<(), String> {
    Err("Güncelleme bu platformda desteklenmiyor".to_string())
}

#[cfg(all(mobile, not(target_os = "android")))]
#[tauri::command]
fn apply_update(_version: Option<String>) -> Result<(), String> {
    Err("Güncelleme bu platformda desteklenmiyor".to_string())
}

#[cfg(all(mobile, not(target_os = "android")))]
#[tauri::command]
fn open_release_page() -> Result<(), String> {
    Err("Güncelleme bu platformda desteklenmiyor".to_string())
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn install_permission() -> Result<bool, String> {
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    ensure_webview2();
    #[cfg(desktop)]
    cleanup_old_update();
    tauri::Builder::default()
        .plugin(native_plugin())
        .invoke_handler(tauri::generate_handler![
            save_pdf,
            print_pdf,
            list_printers,
            tspl_raw_print,
            tspl_net_print,
            open_url,
            app_platform,
            app_version,
            check_update,
            download_update,
            apply_update,
            install_permission,
            open_release_page
        ])
        .run(tauri::generate_context!())
        .expect("Baskı Düzenleyici başlatılamadı");
}
