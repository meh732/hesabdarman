package ir.hesabdar.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlarmManager
import android.app.DownloadManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ComponentName
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.Settings
import android.speech.RecognizerIntent
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraUri: Uri? = null
    private var pendingFileChooserParams: WebChromeClient.FileChooserParams? = null
    private var pendingPermissionRequest: PermissionRequest? = null
    private var pendingSharedSmsText: String? = null
    private var webPageLoaded = false

    companion object {
        const val PREFS_NAME = "hesabdari_native_prefs"
        const val KEY_PENDING_SMS = "pending_sms_queue"
        const val KEY_SITE_URL = "connected_site_url"
        const val KEY_CONN_MODE = "connection_mode"
        const val KEY_ADS_ENABLED = "ads_enabled"
        const val CHANNEL_ID = "hesabdari_reminders"
        var activeInstance: MainActivity? = null
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    private val webPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (req != null) {
            val allGranted = perms.values.all { it }
            if (allGranted) {
                req.grant(req.resources)
            } else {
                req.deny()
            }
        }
    }

    private val cameraForChooserLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        launchFileChooserIntent(includeCamera = granted)
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        val camUri = pendingCameraUri
        pendingCameraUri = null
        if (callback == null) return@registerForActivityResult

        if (result.resultCode != Activity.RESULT_OK) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }

        val uris = mutableListOf<Uri>()
        val clip = result.data?.clipData
        if (clip != null && clip.itemCount > 0) {
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        }
        result.data?.data?.let { if (!uris.contains(it)) uris.add(it) }
        if (uris.isEmpty() && camUri != null) {
            uris.add(camUri)
        }
        callback.onReceiveValue(if (uris.isNotEmpty()) uris.toTypedArray() else null)
    }

    private val speechRecognizerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val text = matches?.firstOrNull()?.trim() ?: ""
            if (text.isNotEmpty()) {
                val esc = JSONObject.quote(text)
                runOnUiThread {
                    if (this::webView.isInitialized) {
                        webView.evaluateJavascript(
                            "window.onAndroidVoiceResult && window.onAndroidVoiceResult($esc);",
                            null
                        )
                    }
                }
            } else {
                dispatchVoiceError("صدایی تشخیص داده نشد؛ لطفاً دوباره صحبت کنید.")
            }
        } else {
            dispatchVoiceError("تشخیص صوت لغو شد یا صدایی دریافت نشد.")
        }
    }

    /**
     * Serves bundled web files from assets/public/ with explicit MIME types and CORS headers
     * so ES modules, CSS, fonts, and SPA routes load reliably on Android 7 through Android 15.
     */
    private inner class PublicAssetsPathHandler : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse? {
            var clean = path.trimStart('/')
            if (clean.startsWith("public/")) {
                clean = clean.removePrefix("public/")
            }
            if (clean.isEmpty() || clean.endsWith("/")) {
                clean += "index.html"
            }

            val headers = mapOf(
                "Access-Control-Allow-Origin" to "*",
                "Cache-Control" to "no-cache"
            )

            try {
                val input = assets.open("public/$clean")
                return WebResourceResponse(
                    guessMimeType(clean),
                    "UTF-8",
                    200,
                    "OK",
                    headers,
                    input
                )
            } catch (_: IOException) {
                val lastSegment = clean.substringAfterLast('/')
                if (!lastSegment.contains('.')) {
                    try {
                        val fallback = assets.open("public/index.html")
                        return WebResourceResponse(
                            "text/html",
                            "UTF-8",
                            200,
                            "OK",
                            headers,
                            fallback
                        )
                    } catch (_: IOException) {
                        // fall through to 404
                    }
                }
                return WebResourceResponse(
                    "text/plain",
                    "UTF-8",
                    404,
                    "Not Found",
                    headers,
                    ByteArrayInputStream("Asset not found: $clean".toByteArray(Charsets.UTF_8))
                )
            }
        }

        private fun guessMimeType(filePath: String): String {
            return when (filePath.substringAfterLast('.', "").lowercase(Locale.US)) {
                "html", "htm" -> "text/html"
                "js", "mjs", "cjs" -> "application/javascript"
                "css" -> "text/css"
                "json" -> "application/json"
                "webmanifest" -> "application/manifest+json"
                "svg" -> "image/svg+xml"
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                "webp" -> "image/webp"
                "ico" -> "image/x-icon"
                "woff2" -> "font/woff2"
                "woff" -> "font/woff"
                "ttf" -> "font/ttf"
                "pdf" -> "application/pdf"
                else -> "application/octet-stream"
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activeInstance = this
        createNotificationChannel()
        BankNotificationListenerService.ensureInstallTimestamp(this)
        extractSharedSmsFromIntent(intent)

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#023A31"))
        webView.isVerticalScrollBarEnabled = true
        webView.isHorizontalScrollBarEnabled = false
        webView.overScrollMode = android.view.View.OVER_SCROLL_IF_CONTENT_SCROLLS
        setContentView(webView)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", PublicAssetsPathHandler())
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            useWideViewPort = true
            loadWithOverviewMode = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            mediaPlaybackRequiresUserGesture = false
            builtInZoomControls = false
            displayZoomControls = false
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") {
                    if (url.path?.endsWith("/api/alanchand-live") == true) {
                        val jsonStr = fetchAlanchandFromNetwork()
                        if (jsonStr.isNotBlank()) {
                            return WebResourceResponse(
                                "application/json",
                                "UTF-8",
                                200,
                                "OK",
                                mapOf(
                                    "Access-Control-Allow-Origin" to "*",
                                    "Cache-Control" to "no-store"
                                ),
                                ByteArrayInputStream(jsonStr.toByteArray(Charsets.UTF_8))
                            )
                        }
                    }
                    return assetLoader.shouldInterceptRequest(url)
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                webPageLoaded = true
                val pending = pendingSharedSmsText
                if (!pending.isNullOrBlank()) {
                    pendingSharedSmsText = null
                    dispatchSmsToWebView("پیامک اشتراکی", pending)
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                this@MainActivity.pendingFileChooserParams = fileChooserParams
                this@MainActivity.pendingCameraUri = null

                val accepts = fileChooserParams?.acceptTypes?.joinToString(",")?.lowercase(Locale.US) ?: ""
                val wantsImage = fileChooserParams?.isCaptureEnabled == true ||
                    accepts.contains("image") ||
                    accepts.isBlank() ||
                    accepts.contains("*/*")

                if (wantsImage) {
                    if (ContextCompat.checkSelfPermission(
                            this@MainActivity,
                            Manifest.permission.CAMERA
                        ) == PackageManager.PERMISSION_GRANTED
                    ) {
                        launchFileChooserIntent(includeCamera = true)
                    } else {
                        cameraForChooserLauncher.launch(Manifest.permission.CAMERA)
                    }
                } else {
                    launchFileChooserIntent(includeCamera = false)
                }
                return true
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val needed = mutableListOf<String>()
                if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                    needed.add(Manifest.permission.RECORD_AUDIO)
                }
                if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    needed.add(Manifest.permission.CAMERA)
                }
                if (needed.isEmpty()) {
                    request.deny()
                    return
                }
                val missing = needed.filter {
                    ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
                }
                if (missing.isEmpty()) {
                    request.grant(request.resources)
                } else {
                    pendingPermissionRequest?.deny()
                    pendingPermissionRequest = request
                    webPermissionLauncher.launch(missing.toTypedArray())
                }
            }
        }

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                handleSpaBackNavigation()
            }
        })

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val mode = prefs.getString(KEY_CONN_MODE, "standalone")
        val siteUrl = prefs.getString(KEY_SITE_URL, "") ?: ""

        if (mode == "connected" && siteUrl.startsWith("http")) {
            webView.loadUrl(siteUrl)
        } else {
            webView.loadUrl("https://appassets.androidplatform.net/index.html")
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractSharedSmsFromIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        if (webPageLoaded && this::webView.isInitialized) {
            val enabled = BankNotificationListenerService.isServiceEnabled(this)
            webView.evaluateJavascript(
                "window.onAndroidSmsPermissionChanged && window.onAndroidSmsPermissionChanged($enabled);",
                null
            )
        }
    }

    private fun extractSharedSmsFromIntent(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        if (intent.type?.startsWith("text/") != true) return
        val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
        if (sharedText.isEmpty()) return
        if (webPageLoaded && this::webView.isInitialized) {
            dispatchSmsToWebView("پیامک اشتراکی", sharedText)
        } else {
            pendingSharedSmsText = sharedText
        }
    }

    private fun handleSpaBackNavigation() {
        if (!this::webView.isInitialized) {
            finish()
            return
        }
        webView.evaluateJavascript(
            "(function(){ return window.handleAndroidBack ? window.handleAndroidBack() : 'unhandled'; })()"
        ) { rawResult ->
            val clean = rawResult?.trim()?.trim('"') ?: "unhandled"
            when (clean) {
                "handled" -> {
                    // JS closed an open modal, sub-sheet, or went back to the previous tab
                }
                "exit" -> {
                    finish()
                }
                else -> {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        finish()
                    }
                }
            }
        }
    }

    private fun launchFileChooserIntent(includeCamera: Boolean) {
        val params = pendingFileChooserParams
        pendingFileChooserParams = null

        var cameraIntent: Intent? = null
        if (includeCamera) {
            try {
                val captureDir = File(cacheDir, "receipt_captures").apply { mkdirs() }
                val photoFile = File.createTempFile("receipt_", ".jpg", captureDir)
                val photoUri = FileProvider.getUriForFile(
                    this,
                    "$packageName.fileprovider",
                    photoFile
                )
                val probeIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                    putExtra(MediaStore.EXTRA_OUTPUT, photoUri)
                    addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                if (probeIntent.resolveActivity(packageManager) != null) {
                    pendingCameraUri = photoUri
                    cameraIntent = probeIntent
                }
            } catch (_: Exception) {
                pendingCameraUri = null
            }
        }

        val contentIntent = params?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
        }

        if (params?.isCaptureEnabled == true && cameraIntent != null) {
            try {
                fileChooserLauncher.launch(cameraIntent)
                return
            } catch (_: Exception) {
                pendingCameraUri = null
            }
        }

        val finalIntent = if (cameraIntent != null) {
            Intent(Intent.ACTION_CHOOSER).apply {
                putExtra(Intent.EXTRA_INTENT, contentIntent)
                putExtra(Intent.EXTRA_TITLE, "انتخاب تصویر رسید یا گرفتن عکس")
                putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
            }
        } else {
            contentIntent
        }

        try {
            fileChooserLauncher.launch(finalIntent)
        } catch (_: Exception) {
            pendingCameraUri = null
            filePathCallback?.onReceiveValue(null)
            filePathCallback = null
        }
    }

    private fun dispatchVoiceError(message: String) {
        val esc = JSONObject.quote(message)
        runOnUiThread {
            if (this::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.onAndroidVoiceError && window.onAndroidVoiceError($esc);",
                    null
                )
            }
        }
    }

    override fun onDestroy() {
        if (activeInstance === this) activeInstance = null
        super.onDestroy()
    }

    fun dispatchSmsToWebView(sender: String, body: String) {
        val escapedSender = JSONObject.quote(sender)
        val escapedBody = JSONObject.quote(body)
        runOnUiThread {
            if (this::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.onAndroidSmsReceived && window.onAndroidSmsReceived($escapedSender, $escapedBody);",
                    null
                )
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "یادآور ثبت سند و پیامک بانکی",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "اعلان‌های دریافت پیامک بانکی و یادآور ثبت اسناد روزانه"
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    fun postNativeNotification(title: String, body: String, notifId: Int = 1001) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(notifId, notification)
    }

    private fun decodeBase64Payload(base64Data: String): ByteArray {
        val clean = if (base64Data.contains(",")) {
            base64Data.substringAfter(",")
        } else {
            base64Data
        }
        return Base64.decode(clean, Base64.DEFAULT)
    }

    private fun writeBytesToDownloads(fileName: String, bytes: ByteArray, mimeType: String): Uri? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: return null
                contentResolver.openOutputStream(uri)?.use { os ->
                    os.write(bytes)
                }
                uri
            } else {
                val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir
                val outFile = File(dir, fileName)
                outFile.writeBytes(bytes)
                FileProvider.getUriForFile(this, "$packageName.fileprovider", outFile)
            }
        } catch (_: Exception) {
            null
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun isNativeAndroid(): Boolean = true

        @JavascriptInterface
        fun hasSmsPermission(): Boolean {
            return BankNotificationListenerService.isServiceEnabled(this@MainActivity)
        }

        @JavascriptInterface
        fun requestSmsPermission() {
            runOnUiThread {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        val component = ComponentName(
                            this@MainActivity,
                            BankNotificationListenerService::class.java
                        ).flattenToString()
                        val detailIntent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).apply {
                            putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component)
                        }
                        startActivity(detailIntent)
                    } else {
                        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                    }
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                    } catch (_: Exception) {
                        // Notification listener settings unavailable on this device
                    }
                }
            }
        }

        @JavascriptInterface
        fun setAppInstallTimestamp(tsMs: Double) {
            val value = tsMs.toLong()
            if (value <= 0L) return
            val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val existing = prefs.getLong(BankNotificationListenerService.KEY_INSTALL_TIME_MS, 0L)
            if (existing <= 0L || value < existing) {
                prefs.edit().putLong(BankNotificationListenerService.KEY_INSTALL_TIME_MS, value).apply()
            }
        }

        @JavascriptInterface
        fun requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        @JavascriptInterface
        fun startNativeVoiceRecognition(): Boolean {
            return try {
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                    )
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fa-IR")
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "fa-IR")
                    putExtra(
                        RecognizerIntent.EXTRA_PROMPT,
                        "مبلغ و شرح تراکنش را به فارسی بگویید..."
                    )
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                }
                if (intent.resolveActivity(packageManager) == null) {
                    false
                } else {
                    runOnUiThread {
                        speechRecognizerLauncher.launch(intent)
                    }
                    true
                }
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun showNotification(title: String, body: String) {
            postNativeNotification(title, body, (System.currentTimeMillis() % 10000).toInt())
        }

        @JavascriptInterface
        fun scheduleDailyReminder(hour: Int, minute: Int, enabled: Boolean) {
            val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(this@MainActivity, ReminderReceiver::class.java)
            val pi = PendingIntent.getBroadcast(
                this@MainActivity, 2001, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            if (!enabled) {
                am.cancel(pi)
                return
            }
            val cal = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, hour)
                set(Calendar.MINUTE, minute)
                set(Calendar.SECOND, 0)
                if (timeInMillis <= System.currentTimeMillis()) {
                    add(Calendar.DAY_OF_YEAR, 1)
                }
            }
            am.setInexactRepeating(
                AlarmManager.RTC_WAKEUP,
                cal.timeInMillis,
                AlarmManager.INTERVAL_DAY,
                pi
            )
        }

        @JavascriptInterface
        fun consumePendingSms(): String {
            val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(KEY_PENDING_SMS, "[]") ?: "[]"
            prefs.edit().putString(KEY_PENDING_SMS, "[]").apply()
            return raw
        }

        @JavascriptInterface
        fun readRecentBankSmsInbox(limit: Int): String {
            return BankNotificationListenerService.getStoredBankNotifications(this@MainActivity, limit)
        }

        @JavascriptInterface
        fun setConnectionConfig(mode: String, siteUrl: String, adsEnabled: Boolean) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
                .putString(KEY_CONN_MODE, mode)
                .putString(KEY_SITE_URL, siteUrl)
                .putBoolean(KEY_ADS_ENABLED, adsEnabled)
                .apply()
        }

        @JavascriptInterface
        fun saveFileToDownloads(fileName: String, content: String, mimeType: String): Boolean {
            return writeBytesToDownloads(fileName, content.toByteArray(Charsets.UTF_8), mimeType) != null
        }

        @JavascriptInterface
        fun saveBase64FileToDownloads(fileName: String, base64Data: String, mimeType: String): Boolean {
            return try {
                val bytes = decodeBase64Payload(base64Data)
                writeBytesToDownloads(fileName, bytes, mimeType) != null
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun shareBase64File(fileName: String, base64Data: String, mimeType: String, caption: String): Boolean {
            return try {
                val bytes = decodeBase64Payload(base64Data)
                writeBytesToDownloads(fileName, bytes, mimeType)
                val sharedDir = File(cacheDir, "shared_docs").apply { mkdirs() }
                val safeFile = File(sharedDir, fileName)
                safeFile.writeBytes(bytes)
                val contentUri = FileProvider.getUriForFile(
                    this@MainActivity,
                    "$packageName.fileprovider",
                    safeFile
                )

                runOnUiThread {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = mimeType
                        putExtra(Intent.EXTRA_STREAM, contentUri)
                        if (caption.isNotBlank()) {
                            putExtra(Intent.EXTRA_TEXT, caption)
                            putExtra(Intent.EXTRA_TITLE, caption)
                        }
                        clipData = ClipData.newRawUri(fileName, contentUri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    val chooser = Intent.createChooser(shareIntent, "ارسال فایل صورت‌حساب با...").apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(chooser)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun printCurrentPage(jobName: String) {
            runOnUiThread {
                try {
                    val pm = getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return@runOnUiThread
                    val adapter = webView.createPrintDocumentAdapter(jobName.ifBlank { "Hesabdari_Document" })
                    pm.print(
                        jobName.ifBlank { "Hesabdari_Document" },
                        adapter,
                        PrintAttributes.Builder()
                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                            .build()
                    )
                } catch (_: Exception) {
                    // Ignore if print service unavailable on device
                }
            }
        }

        @JavascriptInterface
        fun fetchAlanchandLive(): String {
            return fetchAlanchandFromNetwork()
        }

        @JavascriptInterface
        fun getAppVersionInfo(): String {
            return try {
                val pInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0L))
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(packageName, 0)
                }
                val vCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    pInfo.longVersionCode
                } else {
                    @Suppress("DEPRECATION")
                    pInfo.versionCode.toLong()
                }
                JSONObject().apply {
                    put("versionName", pInfo.versionName ?: "1.3.0")
                    put("versionCode", vCode)
                    put("packageName", packageName)
                }.toString()
            } catch (_: Exception) {
                """{"versionName":"1.3.0","versionCode":4,"packageName":"ir.hesabdar.app"}"""
            }
        }

        @JavascriptInterface
        fun fetchGithubLatestRelease(repoSlug: String): String {
            val cleanRepo = repoSlug.trim().trim('/')
            if (!cleanRepo.contains('/')) return ""
            val latestUrl = "https://api.github.com/repos/$cleanRepo/releases/latest"
            try {
                val conn = (URL(latestUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("User-Agent", "HesabdariKochakMan-Android")
                    setRequestProperty("Accept", "application/vnd.github+json")
                }
                if (conn.responseCode in 200..299) {
                    return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                }
                conn.disconnect()
            } catch (_: Exception) {
                // Fall back to releases list
            }

            return try {
                val listUrl = "https://api.github.com/repos/$cleanRepo/releases?per_page=1"
                val conn2 = (URL(listUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("User-Agent", "HesabdariKochakMan-Android")
                    setRequestProperty("Accept", "application/vnd.github+json")
                }
                if (conn2.responseCode in 200..299) {
                    val arrRaw = conn2.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    val arr = JSONArray(arrRaw)
                    if (arr.length() > 0) arr.getJSONObject(0).toString() else ""
                } else {
                    ""
                }
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun fetchGithubRepoStats(repoSlug: String): String {
            val cleanRepo = repoSlug.trim().trim('/')
            if (!Regex("^[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+$").matches(cleanRepo)) return ""
            fun getJson(urlStr: String): String {
                val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("User-Agent", "HesabdariKochakMan-Android")
                    setRequestProperty("Accept", "application/vnd.github+json")
                }
                return try {
                    if (conn.responseCode in 200..299) {
                        conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    } else {
                        ""
                    }
                } finally {
                    conn.disconnect()
                }
            }
            return try {
                val repoRaw = try { getJson("https://api.github.com/repos/$cleanRepo") } catch (_: Exception) { "" }
                val releasesRaw = try { getJson("https://api.github.com/repos/$cleanRepo/releases?per_page=100") } catch (_: Exception) { "" }
                if (repoRaw.isBlank() && releasesRaw.isBlank()) return ""
                val out = JSONObject()
                if (repoRaw.isNotBlank()) out.put("repo", JSONObject(repoRaw))
                if (releasesRaw.isNotBlank()) out.put("releases", JSONArray(releasesRaw))
                out.toString()
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String, fileName: String): Boolean {
            if (!apkUrl.startsWith("https://")) return false
            val safeName = fileName.ifBlank { "hesabdari-update.apk" }
                .replace(Regex("[^a-zA-Z0-9._-]"), "_")
            return try {
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
                if (dm != null) {
                    val req = DownloadManager.Request(Uri.parse(apkUrl)).apply {
                        setTitle("بروزرسانی حسابداری کوچک من")
                        setDescription(safeName)
                        setMimeType("application/vnd.android.package-archive")
                        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName)
                        addRequestHeader("User-Agent", "HesabdariKochakMan-Android")
                    }
                    dm.enqueue(req)
                    dispatchUpdateProgress(
                        "installing",
                        100,
                        "دانلود نسخه جدید در نوار اعلان گوشی آغاز شد؛ پس از اتمام روی فایل دانلودشده لمس کنید."
                    )
                    runOnUiThread {
                        try {
                            startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
                        } catch (_: Exception) {
                            // Download notification still lets user tap to install
                        }
                    }
                    true
                } else {
                    runOnUiThread {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl)))
                    }
                    true
                }
            } catch (_: Exception) {
                try {
                    runOnUiThread {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(apkUrl)))
                    }
                    true
                } catch (_: Exception) {
                    dispatchUpdateProgress("error", 0, "خطا در آغاز دانلود فایل بروزرسانی.")
                    false
                }
            }
        }

        @JavascriptInterface
        fun saveAutoBackup(jsonContent: String): Boolean {
            return try {
                val fileName = "hesabdari_backup_auto.json"
                val bytes = jsonContent.toByteArray(Charsets.UTF_8)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val projection = arrayOf(MediaStore.Downloads._ID)
                    val selection = "${MediaStore.Downloads.DISPLAY_NAME} = ?"
                    val args = arrayOf(fileName)
                    var existingUri: Uri? = null
                    contentResolver.query(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        projection,
                        selection,
                        args,
                        "${MediaStore.Downloads.DATE_MODIFIED} DESC"
                    )?.use { c ->
                        if (c.moveToFirst()) {
                            val idCol = c.getColumnIndex(MediaStore.Downloads._ID)
                            if (idCol >= 0) {
                                existingUri = ContentUris.withAppendedId(
                                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                                    c.getLong(idCol)
                                )
                            }
                        }
                    }
                    val targetUri = existingUri
                    if (targetUri != null) {
                        contentResolver.openOutputStream(targetUri, "wt")?.use { os ->
                            os.write(bytes)
                        }
                        return true
                    }
                }
                writeBytesToDownloads(fileName, bytes, "application/json") != null
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun checkAndRestoreLatestBackup(): String {
            return try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val projection = arrayOf(
                        MediaStore.Downloads._ID,
                        MediaStore.Downloads.DISPLAY_NAME,
                        MediaStore.Downloads.DATE_MODIFIED
                    )
                    val selection = "${MediaStore.Downloads.DISPLAY_NAME} LIKE ?"
                    val args = arrayOf("%hesabdari_backup%")
                    val cursor = contentResolver.query(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        projection,
                        selection,
                        args,
                        "${MediaStore.Downloads.DATE_MODIFIED} DESC"
                    )
                    cursor?.use { c ->
                        if (c.moveToFirst()) {
                            val idCol = c.getColumnIndex(MediaStore.Downloads._ID)
                            if (idCol >= 0) {
                                val id = c.getLong(idCol)
                                val uri = ContentUris.withAppendedId(
                                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                                    id
                                )
                                contentResolver.openInputStream(uri)?.use { input ->
                                    return input.bufferedReader(Charsets.UTF_8).readText()
                                }
                            }
                        }
                    }
                } else {
                    val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir
                    val autoFile = File(dir, "hesabdari_backup_auto.json")
                    if (autoFile.exists()) {
                        return autoFile.readText(Charsets.UTF_8)
                    }
                }
                ""
            } catch (_: Exception) {
                ""
            }
        }
    }

    private fun dispatchUpdateProgress(status: String, progressPct: Int, message: String) {
        val escStatus = JSONObject.quote(status)
        val escMsg = JSONObject.quote(message)
        runOnUiThread {
            if (this::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.onAndroidUpdateProgress && window.onAndroidUpdateProgress($escStatus, $progressPct, $escMsg);",
                    null
                )
            }
        }
    }

    private fun fetchAlanchandFromNetwork(): String {
        val targetUrl = "https://alanchand.com/live?k=c.usd,g.18ayar,g.abshodeh,g.sekkeh,g.bahar,g.nim,g.rob,g.sek,c.eur,c.aed,x.usdt"
        return try {
            val conn = (URL(targetUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
                )
                setRequestProperty("Accept", "application/json,text/plain,*/*")
            }
            if (conn.responseCode in 200..299) {
                conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            } else {
                ""
            }
        } catch (_: Exception) {
            ""
        }
    }
}
