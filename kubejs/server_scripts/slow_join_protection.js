// Longer spawn protection for players whose PC takes a long time to load in (2026-12-17, user's request for
// Trout_Reporter). On join and on respawn they get Resistance V (no damage from mobs, falls, fire or drowning)
// plus Fire Resistance for 2.5 minutes, so they can't die while the world is still loading on their screen.
// /kill and the void still work. Add names to SJP_PLAYERS (exact Minecraft names, case doesn't matter).
var SJP_PLAYERS = ['trout_reporter']
var SJP_TICKS = 3000   // 2.5 minutes

function sjpProtect(player) {
  if (SJP_PLAYERS.indexOf(String(player.username).toLowerCase()) < 0) return
  player.potionEffects.add('minecraft:resistance', SJP_TICKS, 4, false, true)
  player.potionEffects.add('minecraft:fire_resistance', SJP_TICKS, 0, false, true)
  player.tell(Text.of('Spawn protection: 2.5 minutes').gold())
}

PlayerEvents.loggedIn(function (event) { sjpProtect(event.player) })
PlayerEvents.respawned(function (event) { sjpProtect(event.player) })
