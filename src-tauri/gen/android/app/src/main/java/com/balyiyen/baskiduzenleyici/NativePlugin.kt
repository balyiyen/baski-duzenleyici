package com.balyiyen.baskiduzenleyici

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.util.Base64
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Android tarafındaki yerel köprüler:
 * - savePdf: sistemin "Belge kaydet" ekranıyla PDF kaydeder (content:// URI).
 * - printPdf: Android sistem yazdırma ekranını (yazıcılar + PDF olarak kaydet) açar.
 * - openUrl: dış bağlantıları sistem tarayıcısında açar.
 * - checkUpdate / downloadUpdate / installUpdate / installPermission: GitHub
 *   Releases'taki APK'yı bulur, SHA-256 + paket + imza doğrulamasıyla indirir
 *   ve PackageInstaller ile kurar. Android 12+'da sistem izin verirse sessizce
 *   günceller; aksi halde sistemin kurulum onay ekranını açar.
 */
@TauriPlugin
class NativePlugin(private val activity: Activity) : Plugin(activity) {
    private var pendingPdf: ByteArray? = null

    companion object {
        private const val UPDATE_API = "https://api.github.com/repos/balyiyen/baski-duzenleyici/releases/latest"
        private const val RELEASE_PAGE = "https://github.com/balyiyen/baski-duzenleyici/releases/latest"
        private const val ASSET_PREFIX = "https://github.com/balyiyen/baski-duzenleyici/releases/download/"
        private const val APK_FILE_NAME = "Baski-Duzenleyici.apk"
        private const val MAX_APK_BYTES = 150L * 1024 * 1024

        /** Sürüm etiketli (Baski-Duzenleyici-vX.Y.Z.apk) ve eski adsız APK adlarını eşleştirir. */
        private fun isApkAsset(name: String): Boolean {
            val lower = name.lowercase()
            return lower.startsWith("baski-duzenleyici") && lower.endsWith(".apk")
        }
    }

    @Command
    fun savePdf(invoke: Invoke) {
        val base64 = invoke.getArgs().getString("base64Data", null)
        if (base64 == null) {
            invoke.reject("PDF verisi yok")
            return
        }
        val fileName = invoke.getArgs().getString("defaultName", null) ?: "baski.pdf"
        try {
            pendingPdf = Base64.decode(base64, Base64.DEFAULT)
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "application/pdf"
                putExtra(Intent.EXTRA_TITLE, fileName)
            }
            startActivityForResult(invoke, intent, "savePdfResult")
        } catch (e: Exception) {
            pendingPdf = null
            invoke.reject(e.message ?: "Kaydetme ekranı açılamadı")
        }
    }

    @ActivityCallback
    fun savePdfResult(invoke: Invoke, result: ActivityResult) {
        val bytes = pendingPdf
        pendingPdf = null
        if (result.resultCode != Activity.RESULT_OK) {
            val ret = JSObject()
            ret.put("saved", false)
            invoke.resolve(ret)
            return
        }
        val uri = result.data?.data
        if (uri == null || bytes == null) {
            invoke.reject("Kaydetme konumu alınamadı")
            return
        }
        try {
            val out = activity.contentResolver.openOutputStream(uri, "w")
                ?: throw IllegalStateException("Dosya açılamadı")
            out.use { it.write(bytes) }
            val ret = JSObject()
            ret.put("saved", true)
            ret.put("path", uri.toString())
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject(e.message ?: "Dosya yazılamadı")
        }
    }

    @Command
    fun printPdf(invoke: Invoke) {
        val base64 = invoke.getArgs().getString("base64Data", null)
        if (base64 == null) {
            invoke.reject("PDF verisi yok")
            return
        }
        val jobName = invoke.getArgs().getString("jobName", null) ?: "Baskı"
        val bytes = try {
            Base64.decode(base64, Base64.DEFAULT)
        } catch (e: Exception) {
            invoke.reject(e.message ?: "PDF verisi çözülemedi")
            return
        }
        activity.runOnUiThread {
            try {
                val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
                val adapter = object : PrintDocumentAdapter() {
                    override fun onLayout(
                        oldAttributes: PrintAttributes?,
                        newAttributes: PrintAttributes?,
                        cancellationSignal: CancellationSignal?,
                        callback: LayoutResultCallback,
                        extras: Bundle?
                    ) {
                        if (cancellationSignal?.isCanceled == true) {
                            callback.onLayoutCancelled()
                            return
                        }
                        val info = PrintDocumentInfo.Builder("$jobName.pdf")
                            .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                            .build()
                        callback.onLayoutFinished(info, true)
                    }

                    override fun onWrite(
                        pages: Array<out PageRange>?,
                        destination: ParcelFileDescriptor?,
                        cancellationSignal: CancellationSignal?,
                        callback: WriteResultCallback
                    ) {
                        try {
                            if (cancellationSignal?.isCanceled == true) {
                                callback.onWriteCancelled()
                                return
                            }
                            if (destination == null) {
                                callback.onWriteFailed("Çıktı dosyası açılamadı")
                                return
                            }
                            ParcelFileDescriptor.AutoCloseOutputStream(destination).use { out ->
                                out.write(bytes)
                                out.flush()
                            }
                            callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                        } catch (e: Exception) {
                            callback.onWriteFailed(e.message)
                        }
                    }
                }
                printManager.print(jobName, adapter, null)
                val ret = JSObject()
                ret.put("started", true)
                invoke.resolve(ret)
            } catch (e: Exception) {
                invoke.reject(e.message ?: "Yazdırma ekranı açılamadı")
            }
        }
    }

    @Command
    fun openUrl(invoke: Invoke) {
        val url = invoke.getArgs().getString("url", null)
        if (url == null) {
            invoke.reject("Adres yok")
            return
        }
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
            invoke.resolve(JSObject())
        } catch (e: Exception) {
            invoke.reject(e.message ?: "Bağlantı açılamadı")
        }
    }

    /* ---------- uygulama içi güncelleme ---------- */

    private fun updatePrefs() =
        activity.applicationContext.getSharedPreferences("baski_update", Context.MODE_PRIVATE)

    private fun updateDir(): File =
        File(activity.applicationContext.filesDir, "update").apply { mkdirs() }

    private fun optStr(json: JSONObject, key: String): String? {
        if (!json.has(key) || json.isNull(key)) return null
        return json.optString(key, "").ifEmpty { null }
    }

    private fun toHex(bytes: ByteArray): String {
        val sb = StringBuilder(bytes.size * 2)
        for (b in bytes) {
            val v = b.toInt() and 0xff
            sb.append("0123456789abcdef"[v ushr 4])
            sb.append("0123456789abcdef"[v and 0x0f])
        }
        return sb.toString()
    }

    private fun sha256Hex(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        return toHex(md.digest())
    }

    private fun versionParts(v: String): List<Long> {
        val s = v.trim().trimStart('v', 'V')
        val core = s.split('-', '+').firstOrNull() ?: s
        return core.split('.').map { it.toLongOrNull() ?: 0L }
    }

    private fun isNewer(latest: String, current: String): Boolean {
        val a = versionParts(latest)
        val b = versionParts(current)
        val n = maxOf(a.size, b.size)
        for (i in 0 until n) {
            val x = a.getOrElse(i) { 0L }
            val y = b.getOrElse(i) { 0L }
            if (x != y) return x > y
        }
        return false
    }

    @Suppress("DEPRECATION")
    private fun currentVersionName(): String {
        return try {
            activity.packageManager.getPackageInfo(activity.packageName, 0).versionName ?: "0"
        } catch (e: Exception) {
            "0"
        }
    }

    @Suppress("DEPRECATION")
    private fun archiveInfo(file: File): PackageInfo? {
        val pm = activity.packageManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            pm.getPackageArchiveInfo(file.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES)
        } else {
            pm.getPackageArchiveInfo(file.absolutePath, PackageManager.GET_SIGNATURES)
        }
    }

    @Suppress("DEPRECATION")
    private fun ownInfo(): PackageInfo {
        val pm = activity.packageManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            pm.getPackageInfo(activity.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
        } else {
            pm.getPackageInfo(activity.packageName, PackageManager.GET_SIGNATURES)
        }
    }

    private fun signerCertificate(pm: PackageManager, info: PackageInfo): ByteArray? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signing = info.signingInfo ?: return null
            signing.apkContentsSigners?.firstOrNull()?.toByteArray()
        } else {
            @Suppress("DEPRECATION")
            info.signatures?.firstOrNull()?.toByteArray()
        }
    }

    /** APK paket adı, sürümü ve imzası mevcut uygulamayla uyuşuyor mu? Hata mesajı ya da null döner. */
    private fun verifyApk(file: File, version: String): String? {
        val pm = activity.packageManager
        val archive = archiveInfo(file) ?: return "İndirilen dosya geçerli bir APK değil"
        if (archive.packageName != activity.packageName) return "APK paket adı uyuşmuyor"
        if (archive.versionName != version) return "APK sürümü beklenenle uyuşmuyor (${archive.versionName})"
        val archiveSig = signerCertificate(pm, archive) ?: return "APK imzası okunamadı"
        val ownSig = signerCertificate(pm, ownInfo()) ?: return "Uygulama imzası okunamadı"
        if (!archiveSig.contentEquals(ownSig)) return "APK imzası mevcut uygulamayla uyuşmuyor"
        return null
    }

    /** Kurulu sürümden eski kalmış geçici APK dosyalarını temizler (başarılı kurulum sonrası). */
    private fun cleanupStaleUpdate(current: String) {
        try {
            val prefs = updatePrefs()
            val savedVersion = prefs.getString("version", null) ?: return
            if (isNewer(savedVersion, current)) return
            prefs.getString("apkPath", null)?.let { File(it).delete() }
            updateDir().listFiles()?.forEach { it.deleteRecursively() }
            prefs.edit().clear().apply()
        } catch (_: Exception) {
        }
    }

    /** GitHub varlık adresini açar; yalnızca HTTPS ve GitHub alan adlarına yönlendirme izinlidir. */
    private fun openDownload(urlStr: String): HttpURLConnection {
        var current = urlStr
        for (hop in 0 until 6) {
            val u = URL(current)
            if (u.protocol != "https") throw IllegalStateException("Güvenli olmayan indirme adresi")
            val host = (u.host ?: "").lowercase()
            val allowed = host == "github.com" || host.endsWith(".github.com") || host.endsWith(".githubusercontent.com")
            if (!allowed) throw IllegalStateException("İndirme adresi beklenmeyen kaynaktan")
            val conn = (u.openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000
                readTimeout = 60000
                instanceFollowRedirects = false
                setRequestProperty("User-Agent", "Baski-Duzenleyici-Updater")
                setRequestProperty("Accept", "application/octet-stream")
            }
            val code = try {
                conn.responseCode
            } catch (e: Exception) {
                conn.disconnect()
                throw e
            }
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrEmpty()) throw IllegalStateException("Yönlendirme adresi yok")
                current = URL(u, location).toString()
                continue
            }
            if (code !in 200..299) {
                conn.disconnect()
                throw IllegalStateException("İndirme yanıtı: HTTP $code")
            }
            return conn
        }
        throw IllegalStateException("Çok fazla yönlendirme")
    }

    private fun downloadUpdateBlocking(urlStr: String, digest: String, version: String): File {
        if (!urlStr.startsWith(ASSET_PREFIX)) throw IllegalArgumentException("İndirme adresi beklenmeyen kaynaktan")
        val expected = if (digest.startsWith("sha256:")) digest.substring(7).lowercase() else ""
        if (expected.length != 64 || !expected.all { (it in '0'..'9') || (it in 'a'..'f') }) {
            throw IllegalArgumentException("SHA-256 özeti geçersiz")
        }
        val dir = updateDir()
        val finalFile = File(dir, APK_FILE_NAME)
        // Aynı sürüm daha önce indirildiyse yeniden indirme.
        if (finalFile.isFile && sha256Hex(finalFile) == expected) {
            verifyApk(finalFile, version)?.let { throw IllegalStateException(it) }
            updatePrefs().edit()
                .putString("apkPath", finalFile.absolutePath)
                .putString("version", version)
                .putString("digest", expected)
                .apply()
            return finalFile
        }
        finalFile.delete()
        dir.listFiles()?.forEach { if (it != finalFile) it.deleteRecursively() }
        val part = File(dir, "Baski-Duzenleyici.part.apk")
        part.delete()
        val conn = openDownload(urlStr)
        try {
            val md = MessageDigest.getInstance("SHA-256")
            var total = 0L
            conn.inputStream.use { input ->
                FileOutputStream(part).use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        total += n
                        if (total > MAX_APK_BYTES) throw IllegalStateException("İndirilen dosya çok büyük")
                        md.update(buf, 0, n)
                        out.write(buf, 0, n)
                    }
                    out.fd.sync()
                }
            }
            if (total < 1_000_000L) throw IllegalStateException("İndirilen dosya geçerli bir uygulama değil")
            if (toHex(md.digest()) != expected) throw IllegalStateException("İndirilen dosyanın SHA-256 doğrulaması tutmadı")
            verifyApk(part, version)?.let { throw IllegalStateException(it) }
            if (!part.renameTo(finalFile)) throw IllegalStateException("Güncelleme dosyası yazılamadı")
            updatePrefs().edit()
                .putString("apkPath", finalFile.absolutePath)
                .putString("version", version)
                .putString("digest", expected)
                .apply()
            return finalFile
        } finally {
            conn.disconnect()
            if (part.exists()) part.delete()
        }
    }

    @Command
    fun checkUpdate(invoke: Invoke) {
        Thread {
            var conn: HttpURLConnection? = null
            try {
                val url = URL(UPDATE_API)
                conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 15000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "Baski-Duzenleyici-Updater")
                }
                val code = conn.responseCode
                if (code !in 200..299) throw IllegalStateException("GitHub yanıtı: HTTP $code")
                val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                val json = JSONObject(body)
                val rawTag = optStr(json, "tag_name")?.trim() ?: ""
                val tag = rawTag.trimStart('v', 'V')
                if (tag.isEmpty()) throw IllegalStateException("Sürüm bilgisi okunamadı")
                var assetUrl: String? = null
                var digest: String? = null
                var size: Long? = null
                val assets = json.optJSONArray("assets")
                if (assets != null) {
                    var fallbackUrl: String? = null
                    var fallbackDigest: String? = null
                    var fallbackSize: Long? = null
                    for (i in 0 until assets.length()) {
                        val a = assets.optJSONObject(i) ?: continue
                        val name = optStr(a, "name") ?: continue
                        if (!isApkAsset(name)) continue
                        val aUrl = optStr(a, "browser_download_url")
                        val aDigest = optStr(a, "digest")
                        val aSize = if (!a.isNull("size")) a.optLong("size") else null
                        // Sürüm etiketli ad (Baski-Duzenleyici-vX.Y.Z.apk) tercih edilir.
                        if (rawTag.isNotEmpty() && name.lowercase().contains(rawTag.lowercase())) {
                            assetUrl = aUrl
                            digest = aDigest
                            size = aSize
                            break
                        }
                        if (fallbackUrl == null) {
                            fallbackUrl = aUrl
                            fallbackDigest = aDigest
                            fallbackSize = aSize
                        }
                    }
                    if (assetUrl == null) {
                        assetUrl = fallbackUrl
                        digest = fallbackDigest
                        size = fallbackSize
                    }
                }
                val current = currentVersionName()
                cleanupStaleUpdate(current)
                val ret = JSObject()
                ret.put("current", current)
                ret.put("latest", tag)
                ret.put("hasUpdate", isNewer(tag, current))
                ret.put("url", assetUrl ?: JSONObject.NULL)
                ret.put("digest", digest ?: JSONObject.NULL)
                ret.put("size", size ?: JSONObject.NULL)
                ret.put("releaseUrl", optStr(json, "html_url") ?: RELEASE_PAGE)
                ret.put("notes", optStr(json, "body") ?: JSONObject.NULL)
                activity.runOnUiThread { invoke.resolve(ret) }
            } catch (e: Exception) {
                activity.runOnUiThread { invoke.reject(e.message ?: "GitHub'a ulaşılamadı") }
            } finally {
                conn?.disconnect()
            }
        }.start()
    }

    @Command
    fun downloadUpdate(invoke: Invoke) {
        val args = invoke.getArgs()
        val url = optStr(args, "url")
        val digest = optStr(args, "digest")
        val version = optStr(args, "version")
        if (url == null || digest == null || version == null) {
            invoke.reject("Güncelleme bilgisi eksik")
            return
        }
        Thread {
            try {
                val file = downloadUpdateBlocking(url, digest, version)
                val ret = JSObject()
                ret.put("path", file.absolutePath)
                activity.runOnUiThread { invoke.resolve(ret) }
            } catch (e: Exception) {
                activity.runOnUiThread { invoke.reject(e.message ?: "Güncelleme indirilemedi") }
            }
        }.start()
    }

    private fun canInstallPackages(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            activity.packageManager.canRequestPackageInstalls()

    /** Android 8+ "bilinmeyen uygulamalar" izninin verilip verilmediğini döner. */
    @Command
    fun installPermission(invoke: Invoke) {
        val ret = JSObject()
        ret.put("granted", canInstallPackages())
        invoke.resolve(ret)
    }

    @Command
    fun installUpdate(invoke: Invoke) {
        val version = optStr(invoke.getArgs(), "version")
        if (version == null) {
            invoke.reject("Sürüm bilgisi yok")
            return
        }
        Thread {
            try {
                val prefs = updatePrefs()
                val path = prefs.getString("apkPath", null)
                val savedVersion = prefs.getString("version", null)
                val expected = prefs.getString("digest", null)
                if (path == null || expected == null || savedVersion != version) {
                    throw IllegalStateException("İndirilmiş güncelleme bulunamadı")
                }
                val file = File(path)
                if (!file.isFile) throw IllegalStateException("İndirilmiş güncelleme bulunamadı")
                if (sha256Hex(file) != expected) {
                    file.delete()
                    prefs.edit().clear().apply()
                    throw IllegalStateException("Güncelleme dosyası doğrulamadan geçemedi")
                }
                verifyApk(file, version)?.let { throw IllegalStateException(it) }

                // Android 8+: uygulamanın bilinmeyen kaynaklardan yükleme izni yoksa önce ayar ekranını aç.
                if (!canInstallPackages()) {
                    activity.runOnUiThread {
                        try {
                            val settings = Intent(
                                android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.packageName)
                            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                            activity.startActivity(settings)
                            val ret = JSObject()
                            ret.put("started", false)
                            ret.put("needsPermission", true)
                            invoke.resolve(ret)
                        } catch (e: Exception) {
                            invoke.reject(e.message ?: "Kurulum izni ekranı açılamadı")
                        }
                    }
                    return@Thread
                }

                // APK'yı PackageInstaller oturumuna yaz. Android 12+ (API 31+) ve izin
                // verilmişse "kullanıcı işlemi gerekmez" istenir: sistem uygun görürse
                // sessizce günceller; olmazsa onay ekranı için Intent gelir.
                val installer = activity.packageManager.packageInstaller
                val action = activity.packageName + ".UPDATE_INSTALL_STATUS"
                val params = PackageInstaller.SessionParams(
                    PackageInstaller.SessionParams.MODE_FULL_INSTALL
                ).apply {
                    setAppPackageName(activity.packageName)
                    setSize(file.length())
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        setPackageSource(PackageInstaller.PACKAGE_SOURCE_OTHER)
                    }
                }
                val sessionId = installer.createSession(params)
                var session: PackageInstaller.Session? = null
                var receiverRegistered = false
                val receiver = object : BroadcastReceiver() {
                    override fun onReceive(context: Context, intent: Intent) {
                        val status = intent.getIntExtra(
                            PackageInstaller.EXTRA_STATUS,
                            PackageInstaller.STATUS_FAILURE
                        )
                        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
                        unregister()
                        when (status) {
                            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                                val confirm: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                                } else {
                                    @Suppress("DEPRECATION")
                                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                                }
                                if (confirm == null) {
                                    invoke.reject("Kurulum onay ekranı açılamadı")
                                    return
                                }
                                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                try {
                                    activity.startActivity(confirm)
                                    val ret = JSObject()
                                    ret.put("started", true)
                                    ret.put("pendingUserAction", true)
                                    invoke.resolve(ret)
                                } catch (e: Exception) {
                                    invoke.reject(e.message ?: "Kurulum ekranı açılamadı")
                                }
                            }
                            PackageInstaller.STATUS_SUCCESS -> {
                                val ret = JSObject()
                                ret.put("started", true)
                                ret.put("silent", true)
                                invoke.resolve(ret)
                            }
                            else -> invoke.reject(message ?: "Kurulum başarısız (kod $status)")
                        }
                    }

                    private fun unregister() {
                        if (!receiverRegistered) return
                        receiverRegistered = false
                        try {
                            activity.applicationContext.unregisterReceiver(this)
                        } catch (_: Exception) {
                        }
                    }
                }
                try {
                    ContextCompat.registerReceiver(
                        activity.applicationContext,
                        receiver,
                        IntentFilter(action),
                        ContextCompat.RECEIVER_NOT_EXPORTED
                    )
                    receiverRegistered = true
                    session = installer.openSession(sessionId)
                    file.inputStream().use { input ->
                        session.openWrite("base.apk", 0, file.length()).use { out ->
                            val buf = ByteArray(64 * 1024)
                            while (true) {
                                val n = input.read(buf)
                                if (n <= 0) break
                                out.write(buf, 0, n)
                            }
                            session.fsync(out)
                        }
                    }
                    val statusIntent = Intent(action).setPackage(activity.packageName)
                    // targetSdk 35+: commit() için PendingIntent mutable olmalı (sistem durum bilgisini ekler).
                    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
                    val pending = PendingIntent.getBroadcast(activity, sessionId, statusIntent, flags)
                    val opened = session
                    activity.runOnUiThread {
                        try {
                            opened.commit(pending.intentSender)
                            opened.close()
                        } catch (e: Exception) {
                            try { activity.applicationContext.unregisterReceiver(receiver) } catch (_: Exception) {}
                            try { opened.abandon() } catch (_: Exception) {}
                            try { opened.close() } catch (_: Exception) {}
                            try { installer.abandonSession(sessionId) } catch (_: Exception) {}
                            invoke.reject(e.message ?: "Kurulum başlatılamadı")
                        }
                    }
                } catch (e: Exception) {
                    if (receiverRegistered) {
                        try { activity.applicationContext.unregisterReceiver(receiver) } catch (_: Exception) {}
                    }
                    try { session?.abandon() } catch (_: Exception) {}
                    try { session?.close() } catch (_: Exception) {}
                    try { installer.abandonSession(sessionId) } catch (_: Exception) {}
                    throw e
                }
            } catch (e: Exception) {
                activity.runOnUiThread { invoke.reject(e.message ?: "Kurulum ekranı açılamadı") }
            }
        }.start()
    }
}
