package com.sbrsh.flash.data

import android.content.Context
import org.json.JSONArray

object FlashPrefsStore {
    const val DEFAULT_API_BASE = "https://flash1.cc.cd"
    private const val PREFS_NAME = "flash_native_prefs"

    private const val KEY_API_BASE = "api_base_url"
    private const val KEY_FAV_TEAMS = "fav_teams_json"
    private const val KEY_FAV_LEAGUES = "fav_leagues_json"
    private const val KEY_CACHED_F1 = "cached_f1_json"
    private const val KEY_CACHED_F1_TS = "cached_f1_ts"

    private const val KEY_LIVE_ACTIVE = "live_active"
    private const val KEY_LIVE_KIND = "live_kind"
    private const val KEY_LIVE_ID = "live_id"
    private const val KEY_LIVE_RAW_ID = "live_raw_id"
    private const val KEY_LIVE_SERIES = "live_series_id"
    private const val KEY_LIVE_LEAGUE = "live_league_slug"
    private const val KEY_LIVE_SESSION = "live_session_code"
    private const val KEY_LIVE_TITLE = "live_title"
    private const val KEY_LIVE_SUBTITLE = "live_subtitle"
    private const val KEY_LIVE_SHORT = "live_short_text"
    private const val KEY_LIVE_DEEPLINK = "live_deeplink"
    private const val KEY_LIVE_API_BASE = "live_api_base"
    private const val KEY_LIVE_STARTED_MS = "live_started_ms"

    data class LiveTrackingConfig(
        val active: Boolean,
        val kind: String,
        val id: String,
        val rawId: String,
        val seriesId: String,
        val leagueSlug: String,
        val sessionCode: String,
        val title: String,
        val subtitle: String,
        val shortText: String,
        val deepLink: String,
        val apiBaseUrl: String,
        val startedAtMs: Long,
    )

    private fun prefs(ctx: Context) =
        ctx.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getApiBaseUrl(ctx: Context): String {
        val raw = prefs(ctx).getString(KEY_API_BASE, DEFAULT_API_BASE)?.trim().orEmpty()
        return if (raw.startsWith("https://")) raw.trimEnd('/') else DEFAULT_API_BASE
    }

    fun saveWidgetPrefs(
        ctx: Context,
        favTeams: List<String>,
        favLeagues: List<String>,
        apiBaseUrl: String,
    ) {
        val teamsJson = JSONArray(favTeams.map { it.trim() }.filter { it.isNotEmpty() }).toString()
        val leaguesJson = JSONArray(favLeagues.map { it.trim() }.filter { it.isNotEmpty() }).toString()
        val cleanBase = if (apiBaseUrl.startsWith("https://")) apiBaseUrl.trimEnd('/') else DEFAULT_API_BASE
        prefs(ctx).edit()
            .putString(KEY_FAV_TEAMS, teamsJson)
            .putString(KEY_FAV_LEAGUES, leaguesJson)
            .putString(KEY_API_BASE, cleanBase)
            .apply()
    }

    fun getFavTeams(ctx: Context): List<String> =
        parseJsonStringList(prefs(ctx).getString(KEY_FAV_TEAMS, null))

    fun getFavLeagues(ctx: Context): List<String> =
        parseJsonStringList(prefs(ctx).getString(KEY_FAV_LEAGUES, null))

    fun saveWidgetConfig(ctx: Context, appWidgetId: Int, sport: String, darkTheme: Boolean) {
        val cleanSport = when (sport.lowercase()) {
            "football", "cricket" -> sport.lowercase()
            else -> "auto"
        }
        prefs(ctx).edit()
            .putString("widget_${appWidgetId}_sport", cleanSport)
            .putBoolean("widget_${appWidgetId}_dark", darkTheme)
            .apply()
    }

    fun clearWidgetConfig(ctx: Context, appWidgetId: Int) {
        prefs(ctx).edit()
            .remove("widget_${appWidgetId}_sport")
            .remove("widget_${appWidgetId}_dark")
            .apply()
    }

    fun getWidgetSport(ctx: Context, appWidgetId: Int): String =
        prefs(ctx).getString("widget_${appWidgetId}_sport", "auto") ?: "auto"

    fun isWidgetDark(ctx: Context, appWidgetId: Int): Boolean =
        prefs(ctx).getBoolean("widget_${appWidgetId}_dark", false)

    fun saveCachedScoresJson(ctx: Context, sportKey: String, json: String) {
        prefs(ctx).edit()
            .putString("cached_scores_$sportKey", json)
            .putLong("cached_scores_ts_$sportKey", System.currentTimeMillis())
            .apply()
    }

    fun getCachedScoresJson(ctx: Context, sportKey: String): String? =
        prefs(ctx).getString("cached_scores_$sportKey", null)

    fun getCachedScoresTimestamp(ctx: Context, sportKey: String): Long =
        prefs(ctx).getLong("cached_scores_ts_$sportKey", 0L)

    fun saveCachedF1Json(ctx: Context, json: String) {
        prefs(ctx).edit()
            .putString(KEY_CACHED_F1, json)
            .putLong(KEY_CACHED_F1_TS, System.currentTimeMillis())
            .apply()
    }

    fun getCachedF1Json(ctx: Context): String? =
        prefs(ctx).getString(KEY_CACHED_F1, null)

    fun getCachedF1Timestamp(ctx: Context): Long =
        prefs(ctx).getLong(KEY_CACHED_F1_TS, 0L)

    fun saveLiveTracking(ctx: Context, cfg: LiveTrackingConfig) {
        prefs(ctx).edit()
            .putBoolean(KEY_LIVE_ACTIVE, cfg.active)
            .putString(KEY_LIVE_KIND, cfg.kind)
            .putString(KEY_LIVE_ID, cfg.id)
            .putString(KEY_LIVE_RAW_ID, cfg.rawId)
            .putString(KEY_LIVE_SERIES, cfg.seriesId)
            .putString(KEY_LIVE_LEAGUE, cfg.leagueSlug)
            .putString(KEY_LIVE_SESSION, cfg.sessionCode)
            .putString(KEY_LIVE_TITLE, cfg.title)
            .putString(KEY_LIVE_SUBTITLE, cfg.subtitle)
            .putString(KEY_LIVE_SHORT, cfg.shortText)
            .putString(KEY_LIVE_DEEPLINK, cfg.deepLink)
            .putString(KEY_LIVE_API_BASE, cfg.apiBaseUrl)
            .putLong(KEY_LIVE_STARTED_MS, cfg.startedAtMs)
            .apply()
    }

    fun clearLiveTracking(ctx: Context) {
        prefs(ctx).edit()
            .putBoolean(KEY_LIVE_ACTIVE, false)
            .remove(KEY_LIVE_ID)
            .remove(KEY_LIVE_KIND)
            .apply()
    }

    fun getLiveTracking(ctx: Context): LiveTrackingConfig {
        val p = prefs(ctx)
        return LiveTrackingConfig(
            active = p.getBoolean(KEY_LIVE_ACTIVE, false),
            kind = p.getString(KEY_LIVE_KIND, "").orEmpty(),
            id = p.getString(KEY_LIVE_ID, "").orEmpty(),
            rawId = p.getString(KEY_LIVE_RAW_ID, "").orEmpty(),
            seriesId = p.getString(KEY_LIVE_SERIES, "").orEmpty(),
            leagueSlug = p.getString(KEY_LIVE_LEAGUE, "").orEmpty(),
            sessionCode = p.getString(KEY_LIVE_SESSION, "").orEmpty(),
            title = p.getString(KEY_LIVE_TITLE, "").orEmpty(),
            subtitle = p.getString(KEY_LIVE_SUBTITLE, "").orEmpty(),
            shortText = p.getString(KEY_LIVE_SHORT, "").orEmpty(),
            deepLink = p.getString(KEY_LIVE_DEEPLINK, "flash://open").orEmpty(),
            apiBaseUrl = p.getString(KEY_LIVE_API_BASE, getApiBaseUrl(ctx)).orEmpty(),
            startedAtMs = p.getLong(KEY_LIVE_STARTED_MS, 0L),
        )
    }

    private fun parseJsonStringList(raw: String?): List<String> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val v = arr.optString(i).trim()
                    if (v.isNotEmpty()) add(v)
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }
}
