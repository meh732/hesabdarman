package ir.hesabdar.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Telephony
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

class SmsReceiver : BroadcastReceiver() {

    companion object {
        private val PERSONAL_PHONE_REGEX = Regex("^(?:\\+?98|0098|0)?9\\d{9}$")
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
            "کارت", "خرید", "انتقال", "ریال", "ريال", "تومان",
            "تراکنش", "مبلغ", "بستانکار", "بدهکار", "پایا", "ساتنا", "شبا",
            "بانک"
        )
        private val AMOUNT_DIGIT_REGEX = Regex("\\d[\\d,٬.]{2,}")

        private fun normalizeDigits(input: String): String {
            val sb = StringBuilder(input.length)
            for (ch in input) {
                when (ch) {
                    in '۰'..'۹' -> sb.append(('0'.code + (ch.code - '۰'.code)).toChar())
                    in '٠'..'٩' -> sb.append(('0'.code + (ch.code - '٠'.code)).toChar())
                    else -> sb.append(ch)
                }
            }
            return sb.toString()
        }

        fun isPersonalPhoneSender(sender: String): Boolean {
            val clean = normalizeDigits(sender)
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

            val normSender = normalizeDigits(sender).trim().lowercase(Locale.US)
            val normBody = normalizeDigits(body).lowercase(Locale.US)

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
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val sender = messages[0].originatingAddress ?: "Unknown"
        val body = messages.joinToString("") { it.messageBody ?: "" }
        if (!isBankSms(sender, body)) return

        val active = MainActivity.activeInstance
        if (active != null) {
            active.dispatchSmsToWebView(sender, body)
        } else {
            val prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE)
            val existing = try {
                JSONArray(prefs.getString(MainActivity.KEY_PENDING_SMS, "[]") ?: "[]")
            } catch (_: Exception) {
                JSONArray()
            }
            existing.put(JSONObject().apply {
                put("sender", sender)
                put("body", body)
            })
            prefs.edit().putString(MainActivity.KEY_PENDING_SMS, existing.toString()).apply()
        }

        // Post local Android notification prompting user to categorize the SMS transaction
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
            .setContentTitle("پیامک بانکی جدید از $sender")
            .setContentText("برای تعیین بابت و ثبت سند لمس کنید")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        nm.notify((System.currentTimeMillis() % 10000).toInt(), notif)
    }
}
