// Server speed in the log every 30 s (user, 2026-12-12: "log my fps and tps"). One line, "[perf] server ...", read by
// pack_tools/startup_times.py into pack_tools/perf/startup_report.md. mspt = milliseconds per tick (50 = the limit).
var PL_tick = 0
var PL_FAILED = false
ServerEvents.tick(function (event) {
  PL_tick++
  if (PL_tick % 600 != 0) return
  try {
    var s = event.server
    var ms = -1
    try { ms = Number(s.getCurrentSmoothedTickTime()) } catch (x) {}
    if (ms < 0) try { ms = Number(s.getAverageTickTimeNanos()) / 1e6 } catch (x) {}
    var players = 0
    try { players = s.getPlayerList().getPlayerCount() } catch (x) {}
    console.info('[perf] server mspt=' + ms.toFixed(1) + ' tps=' + Math.min(20, 1000 / Math.max(ms, 1e-3)).toFixed(1)
      + ' players=' + players)
  } catch (e) {
    if (!PL_FAILED) { PL_FAILED = true; console.error('[packtweaks] perf_log error (now silent): ' + e) }
  }
})
