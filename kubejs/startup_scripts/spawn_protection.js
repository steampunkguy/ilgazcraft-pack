// Spawn protection (user, 2026-12-12: "spawn protection for players when they're loading into the world so they
// don't die"). After joining or respawning a player takes no damage until they walk 3 blocks away from where they
// appeared, or for 60 seconds at most: long enough for a slow PC to finish loading the area, short enough that it
// can't be used to tank a fight. Playtest: ghosts kept killing players while their game was still loading in.
// Startup script (native events): needs a game restart after changes.

var SP_until = {}   // UUID -> Date.now() when protection ends
var SP_at = {}      // UUID -> [x, z] where the player appeared
var SP_MS = 60000
var SP_RANGE2 = 9   // 3 blocks, squared

function spUuid(p) {
  try { return String(p.getStringUuid()) } catch (x) {}
  return String(p.getStringUUID())
}

function spStart(p) {
  var id = spUuid(p)
  SP_until[id] = Date.now() + SP_MS
  SP_at[id] = [p.getX(), p.getZ()]
}

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerLoggedInEvent', function (e) {
    try { spStart(e.getEntity()) } catch (x) {}
  })
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerRespawnEvent', function (e) {
    try { if (!e.isEndConquered()) spStart(e.getEntity()) } catch (x) {}
  })
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (e) {
    try {
      var p = e.getEntity()
      if (!p || !p.isPlayer()) return
      var id = spUuid(p)
      var until = SP_until[id]
      if (until == null) return
      var at = SP_at[id]
      var dx = p.getX() - at[0], dz = p.getZ() - at[1]
      if (Date.now() > until || dx * dx + dz * dz > SP_RANGE2) { delete SP_until[id]; delete SP_at[id]; return }
      e.setCanceled(true)
    } catch (x) {}
  })
} catch (e) {
  console.error('[packtweaks] spawn protection not registered: ' + e)
}
