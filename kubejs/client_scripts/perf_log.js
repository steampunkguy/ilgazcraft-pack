// Your FPS in the log every 30 s (user, 2026-12-12: "log my fps and tps"). One line, "[perf] client ...", read by
// pack_tools/startup_times.py into pack_tools/perf/startup_report.md.
var PLC_tick = 0
var PLC_FAILED = false
ClientEvents.tick(function (event) {
  PLC_tick++
  if (PLC_tick % 600 != 0) return
  try {
    var mc = Client
    if (mc.level == null) return
    var fps = -1
    try { fps = Number(mc.getFps()) } catch (x) {}
    if (fps < 0) try { fps = Number(mc.fps) } catch (x) {}
    var pos = ''
    try { pos = ' at ' + Math.round(mc.player.getX()) + ',' + Math.round(mc.player.getZ()) } catch (x) {}
    console.info('[perf] client fps=' + fps + pos)
  } catch (e) {
    if (!PLC_FAILED) { PLC_FAILED = true; console.error('[packtweaks] client perf_log error (now silent): ' + e) }
  }
})
