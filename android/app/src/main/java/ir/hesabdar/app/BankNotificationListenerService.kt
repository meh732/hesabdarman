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
            "com.android.systemui",
            "com.android.chrome",
            "org.mozilla.firefox"
        )

        private data class BankAppPackageHint(
            val packageTokens: List<String>,
            val senderId: String,
            val persianLabel: String
        )

        private val BANK_APP_PACKAGE_HINTS = listOf(
            BankAppPackageHint(listOf("blubank", "blujr", "samanpr.blu", ".blu."), "BLUBANK", "بلوبانک"),
            BankAppPackageHint(listOf("wepod"), "Wepod", "ویپاد (بانک پاسارگاد)"),
            BankAppPackageHint(listOf("pasargad", ".bpi."), "Pasargad", "بانک پاسارگاد"),
            BankAppPackageHint(listOf("bankmellat", ".mellat"), "BankMellat", "بانک ملت"),
            BankAppPackageHint(listOf("refahbank", ".refah"), "RefahBank", "بانک رفاه کارگران"),
            BankAppPackageHint(listOf("ir.bmi", ".bmi.", "melli"), "BMI", "بانک ملی ایران"),
            BankAppPackageHint(listOf("banksepah", ".sepah", "omidbank"), "BankSepah", "بانک سپه"),
            BankAppPackageHint(listOf("tejarat", "bajet"), "Tejarat", "بانک تجارت"),
            BankAppPackageHint(listOf("ir.bsi", ".bsi.", "saderat"), "BSI", "بانک صادرات"),
            BankAppPackageHint(listOf("ir.bki", ".bki.", "keshavarzi", "agri"), "BKI", "بانک کشاورزی"),
            BankAppPackageHint(listOf("maskan"), "BankMaskan", "بانک مسکن"),
            BankAppPackageHint(listOf("sb24", "saman"), "SamanBank", "بانک سامان"),
            BankAppPackageHint(listOf("parsian", ".pec."), "Parsian", "بانک پارسیان"),
            BankAppPackageHint(listOf("enbank", "eghtesad"), "ENBank", "بانک اقتصاد نوین"),
            BankAppPackageHint(listOf("shahr", "citybank"), "ShahrBank", "بانک شهر"),
            BankAppPackageHint(listOf("ayandeh", "ba24", "abank", "kiloo"), "Ayandeh", "بانک آینده"),
            BankAppPackageHint(listOf("sina"), "SinaBank", "بانک سینا"),
            BankAppPackageHint(listOf("resalat", "rqbank"), "Resalat", "بانک رسالت"),
            BankAppPackageHint(listOf("mehriran", "qmb"), "MehrIran", "بانک مهر ایران"),
            BankAppPackageHint(listOf("karafarin"), "Karafarin", "بانک کارآفرین"),
            BankAppPackageHint(listOf("bankdey", "day24"), "DeyBank", "بانک دی"),
            BankAppPackageHint(listOf("postbank"), "PostBank", "پست بانک")
        )

        private val BANK_SENDER_TOKENS = listOf(
            "refah", "mellat", "blubank", "blu", "melli", "bmi", "sepah", "bsi",
            "saderat", "tejarat", "bki", "keshavarzi", "maskan", "pasargad", "bpi", "wepod",
            "saman", "sb24", "parsian", "pec", "enbank", "eghtesad", "shahr",
            "ayandeh", "abank", "sina", "sarmayeh", "karafarin", "dey", "postbank", "resalat",
            "mehriran", "qmb", "bank", "بلو", "ویپاد", "بام", "باجت",
            "983000700", "3000700", "982000700", "9820003", "98300033", "9830009494", "30009494", "98100060"
        )

        private val BANK_BODY_KEYWORDS = listOf(
            "واریز", "برداشت", "موجودی", "مانده", "حساب", "سپرده",
            "کارت", "خرید", "انتقال", "ریال", "تومان", "تومانی", "ریالی",
            "تراکنش", "مبلغ", "بستانکار", "بدهکار", "پایا", "ساتنا", "شبا",
            "بانک", "دریافت", "پرداخت", "کسر", "نشست", "بلوبانک", "ویپاد"
        )

        private val NON_TRANSACTION_KEYWORDS = listOf(
            "رمز پویا", "رمزپویا", "رمز دوم", "رمزدوم", "رمز یکبار", "رمز یک بار",
            "یکبار مصرف", "یک بار مصرف", "یکبارمصرف",
            "رمز انتقال", "رمز جابجایی", "رمز جابه جایی", "رمز تراکنش", "رمز خرید",
            "رمز کارت", "رمز ورود", "رمز عبور", "رمز ثابت", "رمز شما",
            "درخواست رمز", "صدور رمز", "تغییر رمز",
            "کد تایید", "کد تائید", "کد تاییدیه", "کد ارسالی", "کد ورود",
            "کد فعالسازی", "کد فعال سازی", "کد امنیتی", "کد احراز", "کد اعتبارسنجی",
            "کد انتقال", "کد جابجایی", "کد جابه جایی", "کد تراکنش",
            "کد یکبار", "کد یک بار", "کد شناسایی", "کد دوعاملی", "کد دو عاملی", "کد دو مرحله", "کد شما",
            "مدت اعتبار", "ثانیه معتبر", "دقیقه معتبر", "معتبر است",
            "محرمانه", "در اختیار دیگران", "در اختیار کسی", "به کسی ندهید",
            "cvv2", "ناموفق", "عدم موفقیت", "موفق نبود", "موجودی کافی نیست",
            "تراکنش لغو", "لغو شد", "ورود موفق", "ورود به سامانه", "جشنواره", "قرعه کشی", "بدون ضامن"
        )

        private val SAFE_RECEIPT_CODE_REGEX = Regex(
            "کد\\s*(?:پیگیری|رهگیری|ارجاع|شعبه|ملی|پایانه|پذیرنده|ترمینال|پستی|مرجع)\\s*[:：\\-]?\\s*\\d*"
        )
        private val GENERIC_OTP_RAMZ_REGEX = Regex(
            "(?:^|[\\s\\n:：\\-=.,،؛])رمز(?:[\\s\\n]+[^\\s\\n]{1,20}){0,4}[\\s\\n:：\\-=]*\\d{4,12}(?!\\d)"
        )
        private val COMPACT_OTP_RAMZ_REGEX = Regex(
            "(?:^|[\\s\\n:：\\-=.,،؛])رمز\\d{4,12}(?!\\d)"
        )
        private val STANDALONE_RAMZ_REGEX = Regex(
            "(?:^|[\\s\\n:：\\-=.,،؛])رمز(?:$|[\\s\\n:：\\-=.,،؛])"
        )
        private val SETTLEMENT_CONFIRM_REGEX = Regex(
            "(?:مانده|موجودی|واریز\\s*شد|برداشت\\s*شد|بستانکار|بدهکار)"
        )
        private val TRANSFER_OTP_CONTEXT_REGEX = Regex(
            "انتقال\\s*به|کارت\\s*به\\s*کارت"
        )
        private val GENERIC_OTP_CODE_REGEX = Regex(
            "(?:^|[\\s\\n:：\\-=])کد(?:\\s+\\S+){0,2}\\s*[:：\\-=]\\s*\\d{4,12}(?!\\d)"
        )
        private val EXPLICIT_CODE_PREFIX_REGEX = Regex(
            "(?:^|[\\s\\n])کد\\s*(?:تایید|تائید|ارسالی|ورود|امنیتی|انتقال|جابجایی|جابه\\s*جایی|یک\\s*بار|پویا|دوم|کارت)"
        )

        private val AMOUNT_DIGIT_REGEX = Regex("\\d[\\d,٬.]{2,}")

        private fun normalizeText(input: String): String {
            val sb = StringBuilder(input.length)
            for (ch in input) {
                when (ch) {
                    in '۰'..'۹' -> sb.append(('0'.code + (ch.code - '۰'.code)).toChar())
                    in '٠'..'٩' -> sb.append(('0'.code + (ch.code - '٠'.code)).toChar())
                    '\u00A0', '\u202F', in '\u2000'..'\u200A' -> sb.append(' ')
                    '\u061C', '\uFEFF', in '\u200B'..'\u200F', in '\u202A'..'\u202E', in '\u2060'..'\u206F' -> {
                        /* strip zero-width & bidi marks */
                    }
                    in '\u064B'..'\u065F', '\u0670' -> { /* strip diacritics */ }
                    '\u064A', '\u0649', '\u0626' -> sb.append('ی')
                    '\u0643' -> sb.append('ک')
                    '\u0623', '\u0625', '\u0671' -> sb.append('ا')
                    '\u0624' -> sb.append('و')
                    '\u0629', '\u06C0' -> sb.append('ه')
                    else -> sb.append(ch)
                }
            }
            return sb.toString()
        }

        private fun detectBankHintFromPackage(packageName: String): BankAppPackageHint? {
            val lowerPkg = packageName.lowercase(Locale.US)
            return BANK_APP_PACKAGE_HINTS.firstOrNull { hint ->
                hint.packageTokens.any { token -> lowerPkg.contains(token) }
            }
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

        fun isBankSms(sender: String, body: String, fromKnownBankApp: Boolean = false): Boolean {
            if (body.isBlank()) return false
            if (!fromKnownBankApp && isPersonalPhoneSender(sender)) return false

            val normSender = normalizeText(sender).trim().lowercase(Locale.US)
            val normBody = normalizeText(body).replace(Regex("[ \\t]+"), " ").lowercase(Locale.US)
            val strippedBody = SAFE_RECEIPT_CODE_REGEX.replace(normBody, " ")

            if (NON_TRANSACTION_KEYWORDS.any { strippedBody.contains(it) }) return false
            if (Regex("\\b(?:otp|pin|passcode|verification\\s*code)\\b", RegexOption.IGNORE_CASE).containsMatchIn(strippedBody)) return false
            if (GENERIC_OTP_RAMZ_REGEX.containsMatchIn(strippedBody)) return false
            if (COMPACT_OTP_RAMZ_REGEX.containsMatchIn(strippedBody)) return false
            if (STANDALONE_RAMZ_REGEX.containsMatchIn(strippedBody)) {
                if (!SETTLEMENT_CONFIRM_REGEX.containsMatchIn(strippedBody) ||
                    TRANSFER_OTP_CONTEXT_REGEX.containsMatchIn(strippedBody)
                ) {
                    return false
                }
            }
            if (GENERIC_OTP_CODE_REGEX.containsMatchIn(strippedBody)) return false
            if (EXPLICIT_CODE_PREFIX_REGEX.containsMatchIn(strippedBody)) return false

            val hasMoneyDigits = AMOUNT_DIGIT_REGEX.containsMatchIn(normBody)
            var keywordHits = 0
            for (kw in BANK_BODY_KEYWORDS) {
                if (normBody.contains(kw)) keywordHits++
            }

            val senderLooksLikeBank = fromKnownBankApp || BANK_SENDER_TOKENS.any { normSender.contains(it) }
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
                    val sender = obj.optString("sender", "")
                    val body = obj.optString("body", "")
                    if ((ts == 0L || ts >= installTs) && isBankSms(sender, body, true)) {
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
        val rawTitle = (
            extras.getCharSequence(Notification.EXTRA_TITLE_BIG)
                ?: extras.getCharSequence(Notification.EXTRA_TITLE)
                ?: ""
        ).toString().trim()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
        val regularText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim()
        val textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.mapNotNull { it?.toString()?.trim() }
            ?.filter { it.isNotEmpty() }
            ?.joinToString("\n")
            ?.trim()

        val coreBody = listOfNotNull(
            bigText?.takeIf { it.isNotEmpty() },
            regularText?.takeIf { it.isNotEmpty() && it != bigText },
            textLines?.takeIf { it.isNotEmpty() && it != bigText && it != regularText },
            subText?.takeIf { it.isNotEmpty() && it != bigText && it != regularText }
        ).joinToString("\n").trim()

        if (coreBody.isEmpty() && rawTitle.isEmpty()) return

        val pkgHint = detectBankHintFromPackage(pkg)
        val pkgLooksGenericBank = pkg.lowercase(Locale.US).contains("bank")
        val fromKnownBankApp = pkgHint != null || pkgLooksGenericBank

        // Combine title + body when coming from a banking app (e.g., BluBank title="واریز موفق" + text="۱,۵۰۰,۰۰۰ تومان...")
        val combinedBody = if (fromKnownBankApp && rawTitle.isNotEmpty() && !coreBody.contains(rawTitle)) {
            if (coreBody.isNotEmpty()) "${pkgHint?.persianLabel ?: ""}\n$rawTitle\n$coreBody".trim()
            else "${pkgHint?.persianLabel ?: ""}\n$rawTitle".trim()
        } else {
            coreBody.ifEmpty { rawTitle }
        }

        val effectiveSender = when {
            pkgHint != null -> pkgHint.senderId
            rawTitle.isNotEmpty() -> rawTitle
            pkgLooksGenericBank -> pkg.substringAfterLast('.')
            else -> "اعلان بانکی"
        }

        if (!isBankSms(effectiveSender, combinedBody, fromKnownBankApp)) return

        val safeSender = effectiveSender.ifBlank { "اعلان بانکی" }
        val isNew = recordNotificationInPrefs(context, safeSender, combinedBody, sbn.postTime)
        if (!isNew || !dispatchToUi) return

        val active = MainActivity.activeInstance
        if (active != null) {
            active.dispatchSmsToWebView(safeSender, combinedBody)
        } else {
            val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
            val existing = try {
                JSONArray(prefs.getString(MainActivity.KEY_PENDING_SMS, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            existing.put(JSONObject().apply {
                put("sender", safeSender)
                put("body", combinedBody)
            })
            prefs.edit().putString(MainActivity.KEY_PENDING_SMS, existing.toString()).apply()
            postBankReminderNotification(context, pkgHint?.persianLabel ?: safeSender)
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
