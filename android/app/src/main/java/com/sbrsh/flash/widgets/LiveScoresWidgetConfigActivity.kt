package com.sbrsh.flash.widgets

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import com.sbrsh.flash.data.FlashPrefsStore

class LiveScoresWidgetConfigActivity : AppCompatActivity() {

    private var appWidgetId: Int = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(Activity.RESULT_CANCELED)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        val currentSport = FlashPrefsStore.getWidgetSport(this, appWidgetId)
        val currentDark = FlashPrefsStore.isWidgetDark(this, appWidgetId)

        val density = resources.displayMetrics.density
        fun dp(v: Int): Int = (v * density).toInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#F8FAFC"))
            setPadding(dp(24), dp(48), dp(24), dp(28))
        }

        val eyebrow = TextView(this).apply {
            text = "FLASH WIDGET SETUP"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#0D9488"))
        }
        val heading = TextView(this).apply {
            text = "Live Scores Widget"
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#0F172A"))
            setPadding(0, dp(4), 0, dp(18))
        }
        root.addView(eyebrow)
        root.addView(heading)

        // Card container
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                setColor(Color.WHITE)
                cornerRadius = dp(20).toFloat()
                setStroke(dp(1), Color.parseColor("#E2E8F0"))
            }
            setPadding(dp(20), dp(18), dp(20), dp(18))
        }

        val sportTitle = TextView(this).apply {
            text = "Sport Feed"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#0F172A"))
            setPadding(0, 0, 0, dp(6))
        }
        card.addView(sportTitle)

        val sportGroup = RadioGroup(this).apply {
            orientation = RadioGroup.VERTICAL
        }
        val rbAuto = RadioButton(this).apply {
            id = 1001
            text = "All Sports · Followed Teams First (Recommended)"
            setTextColor(Color.parseColor("#0F172A"))
        }
        val rbFootball = RadioButton(this).apply {
            id = 1002
            text = "Football Only"
            setTextColor(Color.parseColor("#0F172A"))
        }
        val rbCricket = RadioButton(this).apply {
            id = 1003
            text = "Cricket Only"
            setTextColor(Color.parseColor("#0F172A"))
        }
        sportGroup.addView(rbAuto)
        sportGroup.addView(rbFootball)
        sportGroup.addView(rbCricket)
        sportGroup.check(
            when (currentSport) {
                "football" -> 1002
                "cricket" -> 1003
                else -> 1001
            }
        )
        card.addView(sportGroup)

        val themeTitle = TextView(this).apply {
            text = "Widget Theme"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#0F172A"))
            setPadding(0, dp(16), 0, dp(6))
        }
        card.addView(themeTitle)

        val themeGroup = RadioGroup(this).apply {
            orientation = RadioGroup.VERTICAL
        }
        val rbLight = RadioButton(this).apply {
            id = 2001
            text = "Nordic Daylight (Light)"
            setTextColor(Color.parseColor("#0F172A"))
        }
        val rbDark = RadioButton(this).apply {
            id = 2002
            text = "Midnight Slate (Dark)"
            setTextColor(Color.parseColor("#0F172A"))
        }
        themeGroup.addView(rbLight)
        themeGroup.addView(rbDark)
        themeGroup.check(if (currentDark) 2002 else 2001)
        card.addView(themeGroup)

        root.addView(card)

        val saveBtn = Button(this).apply {
            text = "Save Widget"
            isAllCaps = false
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#0F172A"))
                cornerRadius = dp(999).toFloat()
            }
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(50),
            ).apply {
                topMargin = dp(22)
            }
            layoutParams = lp
            setOnClickListener {
                val chosenSport = when (sportGroup.checkedRadioButtonId) {
                    1002 -> "football"
                    1003 -> "cricket"
                    else -> "auto"
                }
                val chosenDark = themeGroup.checkedRadioButtonId == 2002

                FlashPrefsStore.saveWidgetConfig(this@LiveScoresWidgetConfigActivity, appWidgetId, chosenSport, chosenDark)
                WidgetSyncWorker.schedulePeriodicSync(this@LiveScoresWidgetConfigActivity)
                WidgetSyncWorker.enqueueImmediateRefresh(this@LiveScoresWidgetConfigActivity)

                val resultValue = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                setResult(Activity.RESULT_OK, resultValue)
                finish()
            }
        }
        root.addView(saveBtn)

        setContentView(root)
    }
}
