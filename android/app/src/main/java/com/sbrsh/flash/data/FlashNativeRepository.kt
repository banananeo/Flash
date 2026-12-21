package com.sbrsh.flash.data

import android.content.Context
import android.graphics.Color
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.zip.GZIPInputStream

object FlashNativeRepository {

    data class WidgetMatchItem(
        val id: String,
        val sport: String,
        val league: String,
        val teamAShort: String,
        val teamAName: String,
        val teamAScore: String,
        val teamBShort: String,
        val teamBName: String,
        val teamBScore: String,
        val minuteOrNote: String,
        val status: String,
        val deepLink: String,
    )

    data class F1DriverRow(
        val pos: Int,
        val code: String,
        val name: String,
        val teamColorHex: String,
        val gap: String,
        val tyre: String,
    )

    data class F1WidgetData(
        val season: String,
        val round: String,
        val raceName: String,
        val circuit: String,
        val country: String,
        val isLive: Boolean,
        val sessionName: String,
        val lapSummary: String,
        val top3: List<F1DriverRow>,
        val deepLink: String,
    )

    data class LiveActivitySnapshot(
        val title: String,
        val subtitle: String,
        val shortCriticalText: String,
        val expandedLines: List<String>,
        val teamACode: String,
        val teamAScore: String,
        val teamBCode: String,
        val teamBScore: String,
        val badgeText: String,
        val isLive: Boolean,
        val isFinished: Boolean,
        val progressCurrent: Int,
        val progressMax: Int,
        val accentColor: Int,
        val deepLink: String,
    )

    private const val COLOR_TEAL = 0xFF0D9488.toInt()
    private const val COLOR_LIVE_ROSE = 0xFFE11D48.toInt()

    private fun httpGetString(urlStr: String, timeoutMs: Int = 9000): String? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Accept-Encoding", "gzip")
                setRequestProperty("User-Agent", "FlashAndroid/1.0")
            }
            val code = conn.responseCode
            if (code !in 200..299) return null
            val rawStream = conn.inputStream
            val stream = if ("gzip".equals(conn.contentEncoding, ignoreCase = true)) {
                GZIPInputStream(rawStream)
            } else {
                rawStream
            }
            BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
        } catch (_: Exception) {
            null
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Exception) {
            }
        }
    }

    suspend fun fetchWidgetMatches(
        ctx: Context,
        sportFilter: String = "auto",
        limit: Int = 4,
    ): List<WidgetMatchItem> = withContext(Dispatchers.IO) {
        val base = FlashPrefsStore.getApiBaseUrl(ctx)
        val favTeams = FlashPrefsStore.getFavTeams(ctx)
        val teamsParam = if (favTeams.isNotEmpty()) {
            "&teams=" + URLEncoder.encode(favTeams.joinToString(","), "UTF-8")
        } else {
            ""
        }

        val url = "$base/api/widget-scores?sport=$sportFilter&limit=$limit$teamsParam"
        val raw = httpGetString(url)
        if (!raw.isNullOrBlank()) {
            val parsed = parseWidgetMatchesFromJson(raw, limit)
            if (parsed.isNotEmpty()) {
                FlashPrefsStore.saveCachedScoresJson(ctx, sportFilter, serializeMatches(parsed))
                return@withContext parsed
            }
        }

        // Seamless fallback when talking to a pre-update /api/widget-scores deploy:
        // fetch /api/football?kind=live & /api/cricket/live directly and rank followed + live matches.
        val fallback = coroutineScope {
            val fbJob = if (sportFilter == "auto" || sportFilter == "football") {
                async { httpGetString("$base/api/football?kind=live") }
            } else null
            val crJob = if (sportFilter == "auto" || sportFilter == "cricket") {
                async { httpGetString("$base/api/cricket/live") }
            } else null
            val fbList = parseFullFeedMatches(fbJob?.await(), "football")
            val crList = parseFullFeedMatches(crJob?.await(), "cricket")
            rankAndInterleave(fbList, crList, favTeams, limit)
        }

        if (fallback.isNotEmpty()) {
            FlashPrefsStore.saveCachedScoresJson(ctx, sportFilter, serializeMatches(fallback))
            return@withContext fallback
        }

        readCachedWidgetMatches(ctx, sportFilter, limit)
    }

    fun readCachedWidgetMatches(
        ctx: Context,
        sportFilter: String = "auto",
        limit: Int = 4,
    ): List<WidgetMatchItem> {
        val cached = FlashPrefsStore.getCachedScoresJson(ctx, sportFilter)
            ?: FlashPrefsStore.getCachedScoresJson(ctx, "auto")
            ?: return emptyList()
        return parseSerializedMatches(cached, limit)
    }

    suspend fun fetchF1WidgetData(ctx: Context): F1WidgetData? = withContext(Dispatchers.IO) {
        val base = FlashPrefsStore.getApiBaseUrl(ctx)
        val raw = httpGetString("$base/api/widget-scores?kind=f1")
        if (!raw.isNullOrBlank()) {
            parseF1WidgetEnvelope(raw)?.let { f1 ->
                FlashPrefsStore.saveCachedF1Json(ctx, serializeF1(f1))
                return@withContext f1
            }
        }

        // Fallback directly to /api/f1standings?kind=telemetry & ?kind=drivers
        val telemRaw = httpGetString("$base/api/f1standings?kind=telemetry")
        val fromTelem = parseF1FromTelemetryRaw(telemRaw)
        if (fromTelem != null) {
            FlashPrefsStore.saveCachedF1Json(ctx, serializeF1(fromTelem))
            return@withContext fromTelem
        }

        val driversRaw = httpGetString("$base/api/f1standings?kind=drivers")
        val fromDrivers = parseF1FromDriversRaw(driversRaw)
        if (fromDrivers != null) {
            FlashPrefsStore.saveCachedF1Json(ctx, serializeF1(fromDrivers))
            return@withContext fromDrivers
        }

        readCachedF1WidgetData(ctx)
    }

    fun readCachedF1WidgetData(ctx: Context): F1WidgetData? {
        val raw = FlashPrefsStore.getCachedF1Json(ctx) ?: return null
        return parseF1Object(runCatching { JSONObject(raw) }.getOrNull())
    }

    suspend fun fetchLiveSnapshot(
        ctx: Context,
        cfg: FlashPrefsStore.LiveTrackingConfig,
    ): LiveActivitySnapshot = withContext(Dispatchers.IO) {
        val base = cfg.apiBaseUrl.ifBlank { FlashPrefsStore.getApiBaseUrl(ctx) }.trimEnd('/')
        when (cfg.kind.lowercase()) {
            "cricket" -> fetchCricketLiveSnapshot(base, cfg)
            "f1" -> fetchF1LiveSnapshot(base, cfg)
            else -> fetchFootballLiveSnapshot(base, cfg)
        }
    }

    private fun fetchFootballLiveSnapshot(
        base: String,
        cfg: FlashPrefsStore.LiveTrackingConfig,
    ): LiveActivitySnapshot {
        val leagueQ = if (cfg.leagueSlug.isNotBlank()) {
            "&league=" + URLEncoder.encode(cfg.leagueSlug, "UTF-8")
        } else ""
        val url = "$base/api/football?kind=detail&id=${URLEncoder.encode(cfg.rawId, "UTF-8")}$leagueQ&t=${System.currentTimeMillis()}"
        val raw = httpGetString(url)
        if (!raw.isNullOrBlank()) {
            runCatching {
                val root = JSONObject(raw)
                val hdr = root.optJSONObject("header")
                if (hdr != null) {
                    val home = hdr.optJSONObject("home")
                    val away = hdr.optJSONObject("away")
                    val hCode = (home?.optString("short")?.takeIf { it.isNotBlank() }
                        ?: home?.optString("name")?.take(3)?.uppercase() ?: "HOM")
                    val aCode = (away?.optString("short")?.takeIf { it.isNotBlank() }
                        ?: away?.optString("name")?.take(3)?.uppercase() ?: "AWY")
                    val hName = home?.optString("name")?.takeIf { it.isNotBlank() } ?: hCode
                    val aName = away?.optString("name")?.takeIf { it.isNotBlank() } ?: aCode
                    val hScore = home?.opt("score")?.toString()?.takeIf { it != "null" } ?: "0"
                    val aScore = away?.opt("score")?.toString()?.takeIf { it != "null" } ?: "0"
                    val status = hdr.optString("status", "live").lowercase()
                    val minute = hdr.optString("minute", "").trim()
                    val league = hdr.optString("league", "Football").trim()

                    val isFin = status == "finished" || status == "ft" || status == "post"
                    val isLive = status == "live" || status == "in"
                    val minNum = Regex("(\\d{1,3})").find(minute)?.groupValues?.getOrNull(1)?.toIntOrNull()
                        ?: if (isFin) 90 else 0

                    val lines = mutableListOf<String>()
                    lines.add("$hName $hScore - $aScore $aName")
                    val latest = root.optJSONObject("latestMoment")?.optString("text").orEmpty().trim()
                    if (latest.isNotEmpty()) lines.add(latest)
                    val events = root.optJSONArray("events")
                    if (events != null) {
                        for (i in (events.length() - 1) downTo maxOf(0, events.length() - 2)) {
                            val ev = events.optJSONObject(i) ?: continue
                            val t = ev.optString("time").trim()
                            val p = ev.optString("player").trim()
                            val ty = ev.optString("type").trim()
                            if (p.isNotEmpty()) lines.add("$t $p ($ty)".trim())
                        }
                    }

                    val badge = when {
                        isFin -> "FT"
                        minute.isNotEmpty() -> minute
                        isLive -> "LIVE"
                        else -> "UPCOMING"
                    }
                    val shortPill = "$badge $hCode $hScore-$aScore".take(18)
                    return LiveActivitySnapshot(
                        title = "$hCode $hScore · $aCode $aScore",
                        subtitle = "$league · $badge",
                        shortCriticalText = shortPill,
                        expandedLines = lines.take(3),
                        teamACode = hCode,
                        teamAScore = hScore,
                        teamBCode = aCode,
                        teamBScore = aScore,
                        badgeText = badge,
                        isLive = isLive,
                        isFinished = isFin,
                        progressCurrent = minNum.coerceIn(0, 90),
                        progressMax = 90,
                        accentColor = if (isLive) COLOR_LIVE_ROSE else COLOR_TEAL,
                        deepLink = cfg.deepLink,
                    )
                }
            }
        }
        return fallbackSnapshotFromConfig(cfg)
    }

    private fun fetchCricketLiveSnapshot(
        base: String,
        cfg: FlashPrefsStore.LiveTrackingConfig,
    ): LiveActivitySnapshot {
        val seriesQ = if (cfg.seriesId.isNotBlank()) {
            "&series=" + URLEncoder.encode(cfg.seriesId, "UTF-8")
        } else ""
        val url = "$base/api/cricket/detail?id=${URLEncoder.encode(cfg.rawId, "UTF-8")}$seriesQ&t=${System.currentTimeMillis()}"
        val raw = httpGetString(url)
        if (!raw.isNullOrBlank()) {
            runCatching {
                val root = JSONObject(raw)
                val hdr = root.optJSONObject("matchHeader")
                val meta = root.optJSONObject("meta")
                val scores = root.optJSONArray("score")

                val statusNote = (meta?.optString("need")?.takeIf { it.isNotBlank() }
                    ?: hdr?.optString("status").orEmpty()).trim()
                val crr = meta?.optString("crr").orEmpty().trim()
                val lowerStatus = statusNote.lowercase()
                val isFin = lowerStatus.contains("won by") ||
                    lowerStatus.contains("match tied") ||
                    lowerStatus.contains("no result") ||
                    lowerStatus.contains("abandoned") ||
                    lowerStatus.contains("drawn")

                var tACode = "T1"
                var tAScore = "–"
                var tBCode = "T2"
                var tBScore = "–"

                if (scores != null && scores.length() > 0) {
                    val s0 = scores.optJSONObject(0)
                    if (s0 != null) {
                        tACode = shortCodeOfTeam(s0.optString("inning", "T1"))
                        val r = s0.opt("r")?.toString().orEmpty()
                        val w = s0.opt("w")?.toString().orEmpty()
                        val o = s0.opt("o")?.toString().orEmpty()
                        tAScore = buildCricketScoreStr(r, w, o)
                    }
                    if (scores.length() > 1) {
                        val s1 = scores.optJSONObject(1)
                        if (s1 != null) {
                            tBCode = shortCodeOfTeam(s1.optString("inning", "T2"))
                            val r = s1.opt("r")?.toString().orEmpty()
                            val w = s1.opt("w")?.toString().orEmpty()
                            val o = s1.opt("o")?.toString().orEmpty()
                            tBScore = buildCricketScoreStr(r, w, o)
                        }
                    }
                }

                val lines = mutableListOf<String>()
                if (statusNote.isNotEmpty()) lines.add(statusNote)
                if (crr.isNotEmpty()) lines.add("CRR $crr")
                val batters = root.optJSONArray("batters")
                if (batters != null && batters.length() > 0) {
                    val batterSummary = buildList {
                        for (i in 0 until minOf(2, batters.length())) {
                            val b = batters.optJSONObject(i) ?: continue
                            val nm = b.optString("name").split(" ").lastOrNull().orEmpty()
                            val r = b.optString("r", "0")
                            val balls = b.optString("b", "0")
                            if (nm.isNotEmpty()) add("$nm $r($balls)")
                        }
                    }.joinToString(" · ")
                    if (batterSummary.isNotEmpty()) lines.add(batterSummary)
                }

                val activeScoreShort = if (tBScore != "–" && tBScore.isNotBlank()) {
                    "$tBCode ${tBScore.substringBefore(" ")}"
                } else {
                    "$tACode ${tAScore.substringBefore(" ")}"
                }

                return LiveActivitySnapshot(
                    title = "$tACode $tAScore · $tBCode $tBScore",
                    subtitle = statusNote.ifEmpty { hdr?.optString("description", "Live Cricket").orEmpty() },
                    shortCriticalText = activeScoreShort.take(18),
                    expandedLines = lines.take(3),
                    teamACode = tACode,
                    teamAScore = tAScore,
                    teamBCode = tBCode,
                    teamBScore = tBScore,
                    badgeText = if (isFin) "RESULT" else "LIVE",
                    isLive = !isFin,
                    isFinished = isFin,
                    progressCurrent = 0,
                    progressMax = 0,
                    accentColor = if (!isFin) COLOR_TEAL else COLOR_LIVE_ROSE,
                    deepLink = cfg.deepLink,
                )
            }
        }
        return fallbackSnapshotFromConfig(cfg)
    }

    private fun fetchF1LiveSnapshot(
        base: String,
        cfg: FlashPrefsStore.LiveTrackingConfig,
    ): LiveActivitySnapshot {
        val sessQ = if (cfg.sessionCode.isNotBlank()) {
            "&session=" + URLEncoder.encode(cfg.sessionCode, "UTF-8")
        } else ""
        val url = "$base/api/f1standings?kind=telemetry$sessQ&t=${System.currentTimeMillis()}"
        val raw = httpGetString(url)
        if (!raw.isNullOrBlank()) {
            runCatching {
                val root = JSONObject(raw)
                val meeting = root.optString("meetingName", "Formula 1")
                val active = root.optJSONObject("activeSession")
                val sessName = active?.optString("name", "Session").orEmpty()
                val sessStatus = active?.optString("status", "live").orEmpty().lowercase()
                val isFin = sessStatus == "finished"
                val isLive = sessStatus == "live"

                val lapObj = root.optJSONObject("sessionMeta")?.optJSONObject("lapCount")
                val curLap = lapObj?.optInt("current", 0) ?: 0
                val totLap = lapObj?.optInt("total", 0) ?: 0

                val drivers = root.optJSONArray("drivers")
                val lines = mutableListOf<String>()
                var p1Code = "F1"
                var p1Color = COLOR_TEAL
                var p2Code = "P2"
                var p2Gap = ""

                if (drivers != null && drivers.length() > 0) {
                    for (i in 0 until minOf(3, drivers.length())) {
                        val d = drivers.optJSONObject(i) ?: continue
                        val acro = d.optString("acro", "---")
                        val tyre = d.optString("tyreCompound", "").take(1)
                        val gap = if (i == 0) {
                            d.optString("bestLapDisplay", "Leader").ifBlank { "Leader" }
                        } else {
                            d.optString("gapToLeader", d.optString("interval", "")).ifBlank { "—" }
                        }
                        if (i == 0) {
                            p1Code = acro
                            p1Color = parseHexColor(d.optString("colour"), COLOR_TEAL)
                        } else if (i == 1) {
                            p2Code = acro
                            p2Gap = gap
                        }
                        val tyreTag = if (tyre.isNotEmpty()) " [$tyre]" else ""
                        lines.add("P${i + 1} $acro$tyreTag · $gap")
                    }
                }

                val lapBadge = when {
                    isFin -> "FINAL"
                    curLap > 0 && totLap > 0 -> "L$curLap/$totLap"
                    curLap > 0 -> "LAP $curLap"
                    else -> "LIVE"
                }

                return LiveActivitySnapshot(
                    title = "$meeting · $sessName",
                    subtitle = lines.firstOrNull() ?: lapBadge,
                    shortCriticalText = "$lapBadge $p1Code".take(18),
                    expandedLines = lines,
                    teamACode = "P1 $p1Code",
                    teamAScore = lapBadge,
                    teamBCode = "P2 $p2Code",
                    teamBScore = p2Gap.ifBlank { "—" },
                    badgeText = lapBadge,
                    isLive = isLive,
                    isFinished = isFin,
                    progressCurrent = if (totLap > 0) curLap.coerceIn(0, totLap) else 0,
                    progressMax = if (totLap > 0) totLap else 0,
                    accentColor = p1Color,
                    deepLink = cfg.deepLink.ifBlank { "flash://open?view=f1" },
                )
            }
        }
        return fallbackSnapshotFromConfig(cfg)
    }

    private fun fallbackSnapshotFromConfig(cfg: FlashPrefsStore.LiveTrackingConfig): LiveActivitySnapshot {
        return LiveActivitySnapshot(
            title = cfg.title.ifBlank { "Flash Live Tracker" },
            subtitle = cfg.subtitle.ifBlank { "Updating live score…" },
            shortCriticalText = cfg.shortText.ifBlank { "FLASH LIVE" }.take(18),
            expandedLines = listOfNotNull(cfg.subtitle.takeIf { it.isNotBlank() }),
            teamACode = cfg.title.substringBefore("·").trim().take(10),
            teamAScore = "",
            teamBCode = cfg.title.substringAfter("·", "").trim().take(10),
            teamBScore = "",
            badgeText = "LIVE",
            isLive = true,
            isFinished = false,
            progressCurrent = 0,
            progressMax = 0,
            accentColor = COLOR_TEAL,
            deepLink = cfg.deepLink,
        )
    }

    private fun parseWidgetMatchesFromJson(raw: String, limit: Int): List<WidgetMatchItem> {
        return try {
            val root = JSONObject(raw)
            val arr = root.optJSONArray("matches")
            if (arr != null && arr.length() > 0) {
                buildList {
                    for (i in 0 until minOf(limit, arr.length())) {
                        parseSingleWidgetMatch(arr.optJSONObject(i))?.let { add(it) }
                    }
                }
            } else {
                // Only use single `match` directly if limit == 1; otherwise return empty to trigger rich multi-match fallback
                if (limit == 1) {
                    listOfNotNull(parseSingleWidgetMatch(root.optJSONObject("match")))
                } else {
                    emptyList()
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun parseSingleWidgetMatch(m: JSONObject?): WidgetMatchItem? {
        if (m == null) return null
        val sport = m.optString("sport", "football")
        val id = m.optString("id", "")
        val aObj = m.optJSONObject("teamAObj")
        val bObj = m.optJSONObject("teamBObj")

        val rawTeamA = m.optString("teamA", "HOM 0").trim()
        val rawTeamB = m.optString("teamB", "AWY 0").trim()

        val aShort = aObj?.optString("short")?.takeIf { it.isNotBlank() }
            ?: rawTeamA.substringBefore(" ").ifBlank { "T1" }
        val aScore = aObj?.optString("score")?.takeIf { it.isNotBlank() }
            ?: rawTeamA.substringAfter(" ", "–").ifBlank { "–" }
        val bShort = bObj?.optString("short")?.takeIf { it.isNotBlank() }
            ?: rawTeamB.substringBefore(" ").ifBlank { "T2" }
        val bScore = bObj?.optString("score")?.takeIf { it.isNotBlank() }
            ?: rawTeamB.substringAfter(" ", "–").ifBlank { "–" }

        val deep = m.optString("nativeDeepLink").takeIf { it.isNotBlank() }
            ?: m.optString("deepLink").let { dl ->
                if (dl.startsWith("/")) "flash://open${dl.removePrefix("/")}" else "flash://open?view=scores"
            }

        return WidgetMatchItem(
            id = id,
            sport = sport,
            league = m.optString("league", sport.replaceFirstChar { it.uppercase() }),
            teamAShort = aShort,
            teamAName = aObj?.optString("name")?.takeIf { it.isNotBlank() } ?: aShort,
            teamAScore = aScore,
            teamBShort = bShort,
            teamBName = bObj?.optString("name")?.takeIf { it.isNotBlank() } ?: bShort,
            teamBScore = bScore,
            minuteOrNote = m.optString("minute", ""),
            status = m.optString("status", "scheduled"),
            deepLink = deep,
        )
    }

    private fun parseFullFeedMatches(raw: String?, sport: String): List<WidgetMatchItem> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val arr = if (raw.trimStart().startsWith("[")) {
                JSONArray(raw)
            } else {
                JSONObject(raw).optJSONArray("matches") ?: JSONArray()
            }
            buildList {
                for (i in 0 until arr.length()) {
                    val m = arr.optJSONObject(i) ?: continue
                    val id = m.optString("id")
                    val tA = m.optJSONObject("teamA") ?: continue
                    val tB = m.optJSONObject("teamB") ?: continue
                    val status = m.optString("status", "scheduled")
                    val shortA = tA.optString("short", "T1")
                    val shortB = tB.optString("short", "T2")
                    val scoreA = tA.opt("score")?.toString()?.takeIf { it != "null" && it.isNotBlank() }
                        ?: if (status == "scheduled") "–" else "0"
                    val scoreB = tB.opt("score")?.toString()?.takeIf { it != "null" && it.isNotBlank() }
                        ?: if (status == "scheduled") "–" else "0"
                    val note = if (sport == "cricket") {
                        m.optJSONObject("meta")?.optString("need")?.takeIf { it.isNotBlank() }
                            ?: if (status == "live") "LIVE" else m.optString("minute", "")
                    } else {
                        m.optString("minute").ifBlank { m.optString("kickoffLabel", "") }
                    }
                    add(
                        WidgetMatchItem(
                            id = id,
                            sport = sport,
                            league = m.optString("leagueName").ifBlank { m.optString("league", sport) },
                            teamAShort = shortA,
                            teamAName = tA.optString("name", shortA),
                            teamAScore = scoreA,
                            teamBShort = shortB,
                            teamBName = tB.optString("name", shortB),
                            teamBScore = scoreB,
                            minuteOrNote = note.take(40),
                            status = status,
                            deepLink = "flash://open?view=scores&sport=$sport&match=${URLEncoder.encode(id, "UTF-8")}",
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun rankAndInterleave(
        fb: List<WidgetMatchItem>,
        cr: List<WidgetMatchItem>,
        favTeams: List<String>,
        limit: Int,
    ): List<WidgetMatchItem> {
        val normFavs = favTeams.map { it.lowercase().trim() }.filter { it.length >= 2 }
        val combined = mutableListOf<WidgetMatchItem>()
        val maxLen = maxOf(fb.size, cr.size)
        for (i in 0 until maxLen) {
            if (i < fb.size) combined.add(fb[i])
            if (i < cr.size) combined.add(cr[i])
        }
        fun isFav(m: WidgetMatchItem): Boolean {
            if (normFavs.isEmpty()) return false
            val names = listOf(m.teamAName, m.teamAShort, m.teamBName, m.teamBShort).map { it.lowercase() }
            return normFavs.any { f -> names.any { n -> n == f || (f.length >= 3 && n.contains(f)) } }
        }
        fun rank(m: WidgetMatchItem): Int {
            val fav = isFav(m)
            return when {
                m.status == "live" && fav -> 0
                m.status == "live" -> 1
                m.status == "scheduled" && fav -> 2
                fav -> 3
                m.status == "scheduled" -> 4
                else -> 5
            }
        }
        return combined.sortedBy { rank(it) }.take(limit)
    }

    private fun parseF1WidgetEnvelope(raw: String): F1WidgetData? {
        return try {
            val root = JSONObject(raw)
            parseF1Object(root.optJSONObject("f1"))
        } catch (_: Exception) {
            null
        }
    }

    private fun parseF1Object(f1: JSONObject?): F1WidgetData? {
        if (f1 == null) return null
        val topArr = f1.optJSONArray("top3") ?: JSONArray()
        val drivers = buildList {
            for (i in 0 until minOf(3, topArr.length())) {
                val d = topArr.optJSONObject(i) ?: continue
                add(
                    F1DriverRow(
                        pos = d.optInt("pos", i + 1),
                        code = d.optString("code", "---"),
                        name = d.optString("name", ""),
                        teamColorHex = d.optString("teamColor", "0D9488").removePrefix("#"),
                        gap = d.optString("gap", ""),
                        tyre = d.optString("tyre", ""),
                    )
                )
            }
        }
        return F1WidgetData(
            season = f1.optString("season", ""),
            round = f1.optString("round", ""),
            raceName = f1.optString("raceName", "Formula 1"),
            circuit = f1.optString("circuit", ""),
            country = f1.optString("country", ""),
            isLive = f1.optBoolean("isLive", false),
            sessionName = f1.optString("sessionName", "Session"),
            lapSummary = f1.optString("lapSummary", ""),
            top3 = drivers,
            deepLink = f1.optString("deepLink", "flash://open?view=f1"),
        )
    }

    private fun parseF1FromTelemetryRaw(raw: String?): F1WidgetData? {
        if (raw.isNullOrBlank()) return null
        return try {
            val root = JSONObject(raw)
            if (root.optBoolean("telemetryClosed", false)) return null
            val driversArr = root.optJSONArray("drivers") ?: return null
            if (driversArr.length() == 0) return null
            val active = root.optJSONObject("activeSession")
            val isLive = active?.optString("status") == "live"
            val sessName = active?.optString("name", "Session").orEmpty()
            val lapCount = root.optJSONObject("sessionMeta")?.optJSONObject("lapCount")
            val cur = lapCount?.optInt("current", 0) ?: 0
            val tot = lapCount?.optInt("total", 0) ?: 0
            val lapSummary = when {
                cur > 0 && tot > 0 -> "Lap $cur/$tot"
                isLive -> "LIVE · $sessName"
                else -> "FINAL · $sessName"
            }
            val top3 = buildList {
                for (i in 0 until minOf(3, driversArr.length())) {
                    val d = driversArr.optJSONObject(i) ?: continue
                    add(
                        F1DriverRow(
                            pos = d.optInt("pos", i + 1),
                            code = d.optString("acro", "---"),
                            name = d.optString("name", ""),
                            teamColorHex = d.optString("colour", "0D9488").removePrefix("#"),
                            gap = if (i == 0) d.optString("bestLapDisplay", "Leader") else d.optString("gapToLeader", d.optString("interval", "")),
                            tyre = d.optString("tyreCompound", "").take(1),
                        )
                    )
                }
            }
            F1WidgetData(
                season = "",
                round = "",
                raceName = root.optString("meetingName", "Formula 1"),
                circuit = root.optString("location", ""),
                country = root.optString("country", ""),
                isLive = isLive,
                sessionName = sessName,
                lapSummary = lapSummary,
                top3 = top3,
                deepLink = "flash://open?view=f1",
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun parseF1FromDriversRaw(raw: String?): F1WidgetData? {
        if (raw.isNullOrBlank()) return null
        return try {
            val root = JSONObject(raw)
            val rows = root.optJSONArray("rows") ?: return null
            if (rows.length() == 0) return null
            val top3 = buildList {
                for (i in 0 until minOf(3, rows.length())) {
                    val r = rows.optJSONObject(i) ?: continue
                    add(
                        F1DriverRow(
                            pos = r.optInt("pos", i + 1),
                            code = r.optString("acro", "---"),
                            name = r.optString("name", ""),
                            teamColorHex = r.optString("colour", "0D9488").removePrefix("#"),
                            gap = "${r.optInt("points", 0)} pts",
                            tyre = "",
                        )
                    )
                }
            }
            F1WidgetData(
                season = root.optString("season", ""),
                round = root.optString("round", ""),
                raceName = "F1 World Championship",
                circuit = "Round ${root.optString("round", "")}",
                country = "",
                isLive = false,
                sessionName = "Drivers Standings",
                lapSummary = "Top 3 Championship",
                top3 = top3,
                deepLink = "flash://open?view=f1",
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun serializeMatches(list: List<WidgetMatchItem>): String {
        val arr = JSONArray()
        for (m in list) {
            arr.put(
                JSONObject()
                    .put("id", m.id)
                    .put("sport", m.sport)
                    .put("league", m.league)
                    .put("teamAShort", m.teamAShort)
                    .put("teamAName", m.teamAName)
                    .put("teamAScore", m.teamAScore)
                    .put("teamBShort", m.teamBShort)
                    .put("teamBName", m.teamBName)
                    .put("teamBScore", m.teamBScore)
                    .put("minuteOrNote", m.minuteOrNote)
                    .put("status", m.status)
                    .put("deepLink", m.deepLink)
            )
        }
        return arr.toString()
    }

    private fun parseSerializedMatches(raw: String, limit: Int): List<WidgetMatchItem> {
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until minOf(limit, arr.length())) {
                    val o = arr.optJSONObject(i) ?: continue
                    add(
                        WidgetMatchItem(
                            id = o.optString("id"),
                            sport = o.optString("sport", "football"),
                            league = o.optString("league"),
                            teamAShort = o.optString("teamAShort"),
                            teamAName = o.optString("teamAName"),
                            teamAScore = o.optString("teamAScore"),
                            teamBShort = o.optString("teamBShort"),
                            teamBName = o.optString("teamBName"),
                            teamBScore = o.optString("teamBScore"),
                            minuteOrNote = o.optString("minuteOrNote"),
                            status = o.optString("status"),
                            deepLink = o.optString("deepLink", "flash://open?view=scores"),
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun serializeF1(f1: F1WidgetData): String {
        val arr = JSONArray()
        for (d in f1.top3) {
            arr.put(
                JSONObject()
                    .put("pos", d.pos)
                    .put("code", d.code)
                    .put("name", d.name)
                    .put("teamColor", d.teamColorHex)
                    .put("gap", d.gap)
                    .put("tyre", d.tyre)
            )
        }
        return JSONObject()
            .put("season", f1.season)
            .put("round", f1.round)
            .put("raceName", f1.raceName)
            .put("circuit", f1.circuit)
            .put("country", f1.country)
            .put("isLive", f1.isLive)
            .put("sessionName", f1.sessionName)
            .put("lapSummary", f1.lapSummary)
            .put("top3", arr)
            .put("deepLink", f1.deepLink)
            .toString()
    }

    private fun shortCodeOfTeam(inningTitle: String): String {
        val clean = inningTitle.replace(Regex("(?i)innings.*"), "").trim()
        if (clean.length <= 4) return clean.uppercase().ifBlank { "TM" }
        val words = clean.split(Regex("\\s+")).filter { it.isNotBlank() }
        return if (words.size >= 2) {
            words.take(3).mapNotNull { it.firstOrNull()?.uppercaseChar() }.joinToString("")
        } else {
            clean.take(3).uppercase()
        }
    }

    private fun buildCricketScoreStr(r: String, w: String, o: String): String {
        if (r.isBlank() || r == "null") return "–"
        val wk = if (w.isNotBlank() && w != "null" && w != "10") "/$w" else if (w == "10") "" else ""
        val ov = if (o.isNotBlank() && o != "null") " ($o)" else ""
        return "$r$wk$ov"
    }

    fun parseHexColor(hex: String?, fallback: Int = COLOR_TEAL): Int {
        val clean = hex?.trim()?.removePrefix("#").orEmpty()
        if (clean.length != 6) return fallback
        return try {
            Color.parseColor("#$clean")
        } catch (_: Exception) {
            fallback
        }
    }
}
