package com.sbrsh.flash.widgets

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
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
import com.sbrsh.flash.data.FlashPrefsStore

class LiveScoresGlanceWidget : GlanceAppWidget() {

    override val sizeMode: SizeMode = SizeMode.Responsive(
        setOf(
            DpSize(110.dp, 110.dp),
            DpSize(240.dp, 110.dp),
            DpSize(240.dp, 200.dp),
        )
    )

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val appWidgetId = runCatching {
            GlanceAppWidgetManager(context).getAppWidgetId(id)
        }.getOrDefault(-1)

        val sportPref = if (appWidgetId != -1) FlashPrefsStore.getWidgetSport(context, appWidgetId) else "auto"
        val isDark = if (appWidgetId != -1) FlashPrefsStore.isWidgetDark(context, appWidgetId) else false

        var matches = FlashNativeRepository.readCachedWidgetMatches(context, sportPref, 4)
        if (matches.isEmpty()) {
            matches = FlashNativeRepository.fetchWidgetMatches(context, sportPref, 4)
        }

        provideContent {
            val size = LocalSize.current
            LiveScoresWidgetSurface(
                context = context,
                matches = matches,
                sportPref = sportPref,
                isDark = isDark,
                isCompact = size.width < 190.dp,
                isTall = size.height >= 185.dp,
            )
        }
    }
}

@Composable
private fun LiveScoresWidgetSurface(
    context: Context,
    matches: List<FlashNativeRepository.WidgetMatchItem>,
    sportPref: String,
    isDark: Boolean,
    isCompact: Boolean,
    isTall: Boolean,
) {
    val bg = ColorProvider(if (isDark) Color(0xFF0F172A) else Color(0xFFF8FAFC))
    val cardBg = ColorProvider(if (isDark) Color(0xFF1E293B) else Color(0xFFFFFFFF))
    val ink = ColorProvider(if (isDark) Color(0xFFF8FAFC) else Color(0xFF0F172A))
    val muted = ColorProvider(if (isDark) Color(0xFF94A3B8) else Color(0xFF64748B))
    val teal = ColorProvider(if (isDark) Color(0xFF2DD4BF) else Color(0xFF0D9488))
    val liveRose = ColorProvider(Color(0xFFE11D48))
    val pillBg = ColorProvider(if (isDark) Color(0xFF0F2E2B) else Color(0xFFECFDF5))

    fun openIntent(deepLink: String): Intent =
        Intent(Intent.ACTION_VIEW, Uri.parse(deepLink)).apply {
            setClass(context, MainActivity::class.java)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }

    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(bg)
            .cornerRadius(22.dp)
            .padding(if (isCompact) 10.dp else 12.dp)
    ) {
        // Header Row
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "flash",
                style = TextStyle(
                    color = ink,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                ),
                modifier = GlanceModifier.clickable(
                    actionStartActivity(openIntent("flash://open?view=scores"))
                ),
            )

            if (!isCompact) {
                Spacer(modifier = GlanceModifier.width(6.dp))
                val filterLabel = when (sportPref) {
                    "football" -> "FOOTBALL"
                    "cricket" -> "CRICKET"
                    else -> "LIVE PULSE"
                }
                Text(
                    text = "· $filterLabel",
                    style = TextStyle(
                        color = teal,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                )
            }

            Spacer(modifier = GlanceModifier.defaultWeight())

            Box(
                modifier = GlanceModifier
                    .background(pillBg)
                    .cornerRadius(10.dp)
                    .padding(horizontal = 8.dp, vertical = 3.dp)
                    .clickable(actionRunCallback<RefreshWidgetAction>()),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = if (isCompact) "↻" else "↻ Sync",
                    style = TextStyle(
                        color = teal,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                )
            }
        }

        Spacer(modifier = GlanceModifier.height(8.dp))

        if (matches.isEmpty()) {
            Box(
                modifier = GlanceModifier
                    .fillMaxSize()
                    .background(cardBg)
                    .cornerRadius(16.dp)
                    .padding(12.dp)
                    .clickable(actionStartActivity(openIntent("flash://open?view=scores"))),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "Tap Sync for live scores",
                    style = TextStyle(color = muted, fontSize = 12.sp, fontWeight = FontWeight.Medium),
                )
            }
            return@Column
        }

        if (isCompact) {
            val top = matches.first()
            CompactSingleMatchCard(
                match = top,
                cardBg = cardBg,
                ink = ink,
                muted = muted,
                liveRose = liveRose,
                teal = teal,
                onClickIntent = openIntent(top.deepLink),
            )
        } else {
            val maxItems = if (isTall) minOf(4, matches.size) else minOf(2, matches.size)
            val visible = matches.take(maxItems)
            visible.forEachIndexed { idx, m ->
                WideMatchRow(
                    match = m,
                    cardBg = cardBg,
                    ink = ink,
                    muted = muted,
                    liveRose = liveRose,
                    teal = teal,
                    onClickIntent = openIntent(m.deepLink),
                )
                if (idx < visible.lastIndex) {
                    Spacer(modifier = GlanceModifier.height(6.dp))
                }
            }
        }
    }
}

@Composable
private fun CompactSingleMatchCard(
    match: FlashNativeRepository.WidgetMatchItem,
    cardBg: ColorProvider,
    ink: ColorProvider,
    muted: ColorProvider,
    liveRose: ColorProvider,
    teal: ColorProvider,
    onClickIntent: Intent,
) {
    val isLive = match.status == "live"
    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(cardBg)
            .cornerRadius(16.dp)
            .padding(10.dp)
            .clickable(actionStartActivity(onClickIntent))
    ) {
        Text(
            text = if (isLive) "● LIVE" else match.league.take(14).uppercase(),
            style = TextStyle(
                color = if (isLive) liveRose else muted,
                fontSize = 9.sp,
                fontWeight = FontWeight.Bold,
            ),
            maxLines = 1,
        )
        Spacer(modifier = GlanceModifier.height(4.dp))
        Row(modifier = GlanceModifier.fillMaxWidth()) {
            Text(
                text = match.teamAShort,
                style = TextStyle(color = ink, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(modifier = GlanceModifier.defaultWeight())
            Text(
                text = match.teamAScore,
                style = TextStyle(color = ink, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }
        Spacer(modifier = GlanceModifier.height(2.dp))
        Row(modifier = GlanceModifier.fillMaxWidth()) {
            Text(
                text = match.teamBShort,
                style = TextStyle(color = ink, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(modifier = GlanceModifier.defaultWeight())
            Text(
                text = match.teamBScore,
                style = TextStyle(color = ink, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }
        Spacer(modifier = GlanceModifier.defaultWeight())
        Text(
            text = match.minuteOrNote.ifBlank { match.status.uppercase() },
            style = TextStyle(color = teal, fontSize = 9.sp, fontWeight = FontWeight.Medium),
            maxLines = 1,
        )
    }
}

@Composable
private fun WideMatchRow(
    match: FlashNativeRepository.WidgetMatchItem,
    cardBg: ColorProvider,
    ink: ColorProvider,
    muted: ColorProvider,
    liveRose: ColorProvider,
    teal: ColorProvider,
    onClickIntent: Intent,
) {
    val isLive = match.status == "live"
    Row(
        modifier = GlanceModifier
            .fillMaxWidth()
            .background(cardBg)
            .cornerRadius(14.dp)
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .clickable(actionStartActivity(onClickIntent)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                text = "${match.sport.uppercase()} · ${match.league}",
                style = TextStyle(color = muted, fontSize = 9.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
            Spacer(modifier = GlanceModifier.height(2.dp))
            Text(
                text = "${match.teamAShort} ${match.teamAScore}   vs   ${match.teamBShort} ${match.teamBScore}",
                style = TextStyle(color = ink, fontSize = 13.sp, fontWeight = FontWeight.Bold),
                maxLines = 1,
            )
        }
        Spacer(modifier = GlanceModifier.width(8.dp))
        Text(
            text = if (isLive) {
                "● ${match.minuteOrNote.ifBlank { "LIVE" }.take(12)}"
            } else {
                match.minuteOrNote.ifBlank { match.status.uppercase() }.take(14)
            },
            style = TextStyle(
                color = if (isLive) liveRose else teal,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
            ),
            maxLines = 1,
        )
    }
}

class LiveScoresWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = LiveScoresGlanceWidget()

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetSyncWorker.schedulePeriodicSync(context)
        WidgetSyncWorker.enqueueImmediateRefresh(context)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        super.onDeleted(context, appWidgetIds)
        appWidgetIds.forEach { FlashPrefsStore.clearWidgetConfig(context, it) }
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        WidgetSyncWorker.cancelPeriodicSyncIfNoWidgets(context)
    }
}
