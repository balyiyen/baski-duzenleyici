use base64::Engine;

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
    let _ = std::process::Command::new("powershell")
        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", script])
        .status();
}

/// PDF baytlarını base64 olarak alır, kullanıcıya yerel "Farklı Kaydet"
/// penceresi gösterir ve seçilen yola yazar. İptal edilirse `None` döner.
#[tauri::command]
fn save_pdf(base64_data: String, default_name: String) -> Result<Option<String>, String> {
    let clean: String = default_name
        .chars()
        .map(|c| if matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') { '_' } else { c })
        .collect();
    let file_name = if clean.to_lowercase().ends_with(".pdf") {
        clean
    } else {
        format!("{clean}.pdf")
    };

    let mut dialog = rfd::FileDialog::new()
        .set_title("PDF olarak kaydet")
        .add_filter("PDF", &["pdf"])
        .set_file_name(&file_name);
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    ensure_webview2();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_pdf])
        .run(tauri::generate_context!())
        .expect("Baskı Düzenleyici başlatılamadı");
}
