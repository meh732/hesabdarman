package ir.hesabdar.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

class BankNotificationListenerService : NotificationListenerService() {

    companion object {
        const val KEY_RECENT_BANK_NOTIFS = "recent_bank_notifications_cache"
        const val KEY_INSTALL_TIME_MS = "app_install_timestamp_ms"
        private const val MAX_STORED_NOTIFS = 200

        @Volatile
        var activeListener: BankNotificationListenerService? = null

        private val PERSONAL_PHONE_REGEX = Regex("^(?:\\+?98|0098|0)?9\\d{9}$")

        private val EXCLUDED_PACKAGES = setOf(
            "com.whatsapp",
            "com.whatsapp.w4b",
            "org.telegram.messenger",
            "org.telegram.messenger.web",
            "org.thunderdog.challegram",
            "com.instagram.android",
            "ir.eitaa.messenger",
            "ir.resaneh1.iptv",
            "app.rbmain.a",
            "ir.nasim",
            "com.viber.voip",
            "com.discord",
            "ir.igap.app",
            "com.android.systemui"
        )

        private val BANK_SENDER_TOKENS = listOf(
            "refah", "mellat", "blubank", "blu", "melli", "bmi", "sepah", "bsi",
            "saderat", "tejarat", "bki", "keshavarzi", "maskan", "pasargad", "bpi",
            "saman", "sb24", "parsian", "pec", "enbank", "eghtesad", "shahr",
            "ayandeh", "sina", "sarmayeh", "karafarin", "dey", "postbank", "resalat",
            "mehriran", "qmb", "bank", "983000700", "3000700", "982000700",
            "9820003", "98300033", "9830009494", "30009494", "98100060"
        )

        private val BANK_BODY_KEYWORDS = listOf(
            "واریز", "برداشت", "موجودی", "مانده", "حساب", "سپرده",
            "کارت", "خرید", "انتقال", "ریال", "تومان",
            "تراکنش", "مبلغ", "بستانکار", "بدهکار", "پایا", "ساتنا", "شبا",
            "بانک"
        )

        private val NON_TRANSACTION_KEYWORDS = listOf(
            "رمز پویا", "رمزپویا", "رمز دوم", "رمزدوم", "یکبار مصرف", "یکبارمصرف",
            "کد تایید", "کد تائید", "کد ورود", "کد فعالسازی", "کد امنیتی",
            "کد احراز", "ناموفق", "عدم موفقیت", "موفق نبود", "موجودی کافی نیست",
            "تراکنش لغو", "لغو شد", "تغییر رمز", "ورود موفق", "جشنواره", "قرعه کشی"
        )

        private val AMOUNT_DIGIT_REGEX = Regex("\\d[\\d,٬.]{2,}")

        private fun normalizeText(input: String): String {
            val sb = StringBuilder(input.length)
            for (ch in input) {
                when (ch) {
                    in '۰'..'۹' -> sb.append(('0'.code + (ch.code - '۰'.code)).toChar())
                    in '٠'..'٩' -> sb.append(('0'.code + (ch.code - '٠'.code)).toChar())
                    '\u064A', '\u0649' -> sb.append('ی')
                    '\u0643' -> sb.append('ک')
                    else -> sb.append(ch)
                }
            }
            return sb.toString()
        }

        fun isServiceEnabled(context: Context): Boolean {
            return try {
                NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
            } catch (_: Exception) {
                false
            }
        }

        fun ensureInstallTimestamp(context: Context): Long {
            val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
            val saved = prefs.getLong(KEY_INSTALL_TIME_MS, 0L)
            if (saved > 0L) return saved

            val now = System.currentTimeMillis()
            prefs.edit().putLong(KEY_INSTALL_TIME_MS, now).apply()
            return now
        }

        fun isPersonalPhoneSender(sender: String): Boolean {
            val clean = normalizeText(sender)
                .replace(Regex("[\\s\\-()]+"), "")
                .trim()
            if (clean.isEmpty()) return false
            if (PERSONAL_PHONE_REGEX.matches(clean)) return true
            if (clean.matches(Regex("^(?:\\+?98|0098)?0\\d{9,10}$")) &&
                !clean.startsWith("983000") &&
                !clean.startsWith("982000") &&
                !clean.startsWith("981000")
            ) {
                return true
            }
            return false
        }

        fun isBankSms(sender: String, body: String): Boolean {
            if (body.isBlank()) return false
            if (isPersonalPhoneSender(sender)) return false

            val normSender = normalizeText(sender).trim().lowercase(Locale.US)
            val normBody = normalizeText(body).lowercase(Locale.US)

            if (NON_TRANSACTION_KEYWORDS.any { normBody.contains(it) }) return false
            if (Regex("\\botp\\b", RegexOption.IGNORE_CASE).containsMatchIn(normBody)) return false

            val hasMoneyDigits = AMOUNT_DIGIT_REGEX.containsMatchIn(normBody)
            var keywordHits = 0
            for (kw in BANK_BODY_KEYWORDS) {
                if (normBody.contains(kw)) keywordHits++
            }

            val senderLooksLikeBank = BANK_SENDER_TOKENS.any { normSender.contains(it) }
            return if (senderLooksLikeBank) {
                hasMoneyDigits && keywordHits >= 1
            } else {
                hasMoneyDigits && keywordHits >= 2
            }
        }

        fun getStoredBankNotifications(context: Context, limit: Int): String {
            activeListener?.harvestActiveNotifications(context, dispatchToUi = false)
            val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
            val installTs = ensureInstallTimestamp(context)
            val raw = prefs.getString(KEY_RECENT_BANK_NOTIFS, "[]") ?: "[]"
            return try {
                val arr = JSONArray(raw)
                val out = JSONArray()
                val safeLimit = limit.coerceIn(10, MAX_STORED_NOTIFS)
                for (i in 0 until arr.length()) {
                    if (out.length() >= safeLimit) break
                    val obj = arr.optJSONObject(i) ?: continue
                    val ts = obj.optLong("date", 0L)
                    if (ts == 0L || ts >= installTs) {
                        out.put(obj)
                    }
                }
                out.toString()
            } catch (_: Exception) {
                "[]"
            }
        }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        activeListener = this
        harvestActiveNotifications(this, dispatchToUi = false)
    }

    override fun onListenerDisconnected() {
        if (activeListener === this) {
            activeListener = null
        }
        super.onListenerDisconnected()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        processStatusBarNotification(this, sbn, dispatchToUi = true)
    }

    fun harvestActiveNotifications(context: Context, dispatchToUi: Boolean) {
        try {
            val active = activeNotifications ?: return
            for (sbn in active) {
                processStatusBarNotification(context, sbn, dispatchToUi = dispatchToUi)
            }
        } catch (_: Exception) {
            // Listener permission might be revoked
        }
    }

    private fun processStatusBarNotification(
        context: Context,
        sbn: StatusBarNotification,
        dispatchToUi: Boolean
    ) {
        val pkg = sbn.packageName ?: return
        if (pkg == context.packageName || EXCLUDED_PACKAGES.contains(pkg)) return

        val installTs = ensureInstallTimestamp(context)
        if (sbn.postTime > 0L && sbn.postTime < installTs) return

        val extras = sbn.notification?.extras ?: return
        val sender = (extras.getCharSequence(Notification.EXTRA_TITLE) ?: "").toString().trim()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val regularText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val body = (bigText ?: regularText ?: "").trim()

        if (!isBankSms(sender, body)) return

        val safeSender = sender.ifBlank { "اعلان بانکی" }
        val isNew = recordNotificationInPrefs(context, safeSender, body, sbn.postTime)
        if (!isNew || !dispatchToUi) return

        val active = MainActivity.activeInstance
        if (active != null) {
            active.dispatchSmsToWebView(safeSender, body)
        } else {
            val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
            val existing = try {
                JSONArray(prefs.getString(MainActivity.KEY_PENDING_SMS, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            existing.put(JSONObject().apply {
                put("sender", safeSender)
                put("body", body)
            })
            prefs.edit().putString(MainActivity.KEY_PENDING_SMS, existing.toString()).apply()
            postBankReminderNotification(context, safeSender)
        }
    }

    private fun recordNotificationInPrefs(
        context: Context,
        sender: String,
        body: String,
        dateMs: Long
    ): Boolean {
        val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
        val arr = try {
            JSONArray(prefs.getString(KEY_RECENT_BANK_NOTIFS, "[]") ?: "[]")
        } catch (_: Exception) {
            JSONArray()
        }

        val normalizedKey = "${sender.trim()}|${body.trim()}"
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val k = "${obj.optString("sender").trim()}|${obj.optString("body").trim()}"
            if (k == normalizedKey) {
                return false
            }
        }

        val updated = JSONArray()
        updated.put(JSONObject().apply {
            put("sender", sender)
            put("body", body)
            put("date", dateMs)
        })
        for (i in 0 until arr.length()) {
            if (updated.length() >= MAX_STORED_NOTIFS) break
            updated.put(arr.get(i))
        }
        prefs.edit().putString(KEY_RECENT_BANK_NOTIFS, updated.toString()).apply()
        return true
    }

    private fun postBankReminderNotification(context: Context, sender: String) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                MainActivity.CHANNEL_ID,
                "یادآور ثبت سند و پیامک بانکی",
                NotificationManager.IMPORTANCE_HIGH
            )
            nm.createNotificationChannel(ch)
        }
        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            context, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notif = NotificationCompat.Builder(context, MainActivity.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("تراکنش بانکی جدید از $sender")
            .setContentText("برای تعیین بابت و ثبت سند لمس کنید")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        nm.notify((System.currentTimeMillis() % 10000).toInt(), notif)
    }
}
