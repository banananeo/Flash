package com.sbrsh.flash.widgets

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import com.sbrsh.flash.MainActivity
import com.sbrsh.flash.data.FlashNativeRepository

class F1WeekendGlanceWidget : GlanceAppWidget() {

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        var f1 = FlashNativeRepository.readCachedF1WidgetData(context)
        if (f1 == null) {
            f1 = FlashNativeRepository.fetchF1WidgetData(context)
        }

        provideContent {
            F1WidgetSurface(context = context, f1 = f1)
        }
    }
}

@Composable
private fun F1WidgetSurface(
    context: Context,
    f1: FlashNativeRepository.F1WidgetData?,
) {
    // Dark Pit-Wall Slate theme matching Flash's F1 telemetry cards
    val bg = ColorProvider(Color(0xFF0F172A))
    val cardBg = ColorProvider(Color(0xFF1E293B))
    val white = ColorProvider(Color(0xFFF8FAFC))
    val muted = ColorProvider(Color(0xFF94A3B8))
    val mint = ColorProvider(Color(0xFF2DD4BF))
    val liveRose = ColorProvider(Color(0xFFFB7185))
    val syncBg = ColorProvider(Color(0xFF132F2E))

    val openF1Intent = Intent(Intent.ACTION_VIEW, Uri.parse(f1?.deepLink ?: "flash://open?view=f1")).apply {
        setClass(context, MainActivity::class.java)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }

    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(bg)
            .cornerRadius(22.dp)
            .padding(12.dp)
            .clickable(actionStartActivity(openF1Intent))
    ) {
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = if (f1?.isLive == true) "● LIVE · F1 PIT-WALL" else "FLASH · FORMULA 1",
                style = TextStyle(
                    color = if (f1?.isLive == true) liveRose else mint,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                ),
                maxLines = 1,
            )
            Spacer(modifier = GlanceModifier.defaultWeight())
            Box(
                modifier = GlanceModifier
                    .background(syncBg)
                    .cornerRadius(10.dp)
                    .padding(horizontal = 8.dp, vertical = 3.dp)
                    .clickable(actionRunCallback<RefreshWidgetAction>()),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "↻ Sync",
                    style = TextStyle(color = mint, fontSize = 10.sp, fontWeight = FontWeight.Bold),
                )
            }
        }

        Spacer(modifier = GlanceModifier.height(4.dp))

        if (f1 == null) {
            Box(
                modifier = GlanceModifier.fillMaxSize(),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "Tap Sync for Grand Prix telemetry",
                    style = TextStyle(color = muted, fontSize = 12.sp, fontWeight = FontWeight.Medium),
                )
            }
            return@Column
        }

        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = f1.raceName,
                style = TextStyle(color = white, fontSize = 14.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
                modifier = GlanceModifier.defaultWeight(),
            )
            Spacer(modifier = GlanceModifier.width(8.dp))
            Text(
                text = f1.lapSummary.ifBlank { f1.sessionName },
                style = TextStyle(color = muted, fontSize = 10.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }

        Spacer(modifier = GlanceModifier.height(8.dp))

        if (f1.top3.isNotEmpty()) {
            Row(
                modifier = GlanceModifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                f1.top3.take(3).forEachIndexed { idx, drv ->
                    val teamColorInt = FlashNativeRepository.parseHexColor(drv.teamColorHex)
                    val teamColor = ColorProvider(Color(teamColorInt))
                    Column(
                        modifier = GlanceModifier
                            .defaultWeight()
                            .background(cardBg)
                            .cornerRadius(12.dp)
                            .padding(horizontal = 8.dp, vertical = 6.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = "0${drv.pos}",
                                style = TextStyle(color = teamColor, fontSize = 10.sp, fontWeight = FontWeight.Bold),
                            )
                            Spacer(modifier = GlanceModifier.width(4.dp))
                            Text(
                                text = drv.code,
                                style = TextStyle(color = white, fontSize = 12.sp, fontWeight = FontWeight.Bold),
                                maxLines = 1,
                            )
                            if (drv.tyre.isNotEmpty()) {
                                Spacer(modifier = GlanceModifier.width(3.dp))
                                Text(
                                    text = drv.tyre,
                                    style = TextStyle(color = mint, fontSize = 9.sp, fontWeight = FontWeight.Bold),
                                )
                            }
                        }
                        Spacer(modifier = GlanceModifier.height(2.dp))
                        Text(
                            text = drv.gap.ifBlank { "—" },
                            style = TextStyle(color = muted, fontSize = 10.sp, fontWeight = FontWeight.Medium),
                            maxLines = 1,
                        )
                    }
                    if (idx < minOf(2, f1.top3.lastIndex)) {
                        Spacer(modifier = GlanceModifier.width(6.dp))
                    }
                }
            }
        } else {
            Box(
                modifier = GlanceModifier
                    .fillMaxWidth()
                    .background(cardBg)
                    .cornerRadius(12.dp)
                    .padding(10.dp)
            ) {
                Text(
                    text = "${f1.circuit.ifBlank { f1.country }} · ${f1.sessionName}",
                    style = TextStyle(color = muted, fontSize = 11.sp, fontWeight = FontWeight.Medium),
                    maxLines = 1,
                )
            }
        }
    }
}

class F1WidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = F1WeekendGlanceWidget()

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetSyncWorker.schedulePeriodicSync(context)
        WidgetSyncWorker.enqueueImmediateRefresh(context)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        WidgetSyncWorker.cancelPeriodicSyncIfNoWidgets(context)
    }
}
