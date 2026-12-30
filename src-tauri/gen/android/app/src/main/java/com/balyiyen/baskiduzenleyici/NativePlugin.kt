package com.balyiyen.baskiduzenleyici

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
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
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

/**
 * Android tarafındaki yerel köprüler:
 * - savePdf: sistemin "Belge kaydet" ekranıyla PDF kaydeder (content:// URI).
 * - printPdf: Android sistem yazdırma ekranını (yazıcılar + PDF olarak kaydet) açar.
 * - openUrl: dış bağlantıları sistem tarayıcısında açar.
 */
@TauriPlugin
class NativePlugin(private val activity: Activity) : Plugin(activity) {
    private var pendingPdf: ByteArray? = null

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
}
