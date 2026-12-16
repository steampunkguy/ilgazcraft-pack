// Apotheosis world tiers follow the pack's tiers (2026-12-13; planned in PROGRESSION_DRAFT row 10, Nameless asked
// "has world tiers been reworked"): Frontier at Tier 2, Ascent at Tier 4, Summit at Tier 5, Pinnacle at Tier 7.
// Apotheosis unlocks a world tier when its advancement apotheosis:progression/<tier> is done. Those advancements are
// overridden in kubejs/data/apotheosis/advancement/progression/ with an impossible criterion (no more gear-set / boss
// requirements), and this script grants them once the player has the matching tier stage (tier_locks.js gives the
// stages). Haven stays Apotheosis' own. Unlocking only makes a tier selectable (Ctrl+T); nobody is moved up by force.

var WTU_TIERS = [['frontier', 2], ['ascent', 4], ['summit', 5], ['pinnacle', 7]]

function wtuCheck(player, server) {
  var id
  try { id = String(player.getStringUuid()) } catch (e) { id = String(player.getStringUUID()) }   // KubeJS renames it
  for (var i = 0; i < WTU_TIERS.length; i++) {
    var name = WTU_TIERS[i][0], tier = WTU_TIERS[i][1]
    var flag = 'packtweaks_world_tier_' + name
    if (player.persistentData.getBoolean(flag)) continue
    if (!player.stages.has('tier_' + tier)) continue
    server.runCommandSilent('advancement grant ' + id + ' only apotheosis:progression/' + name)
    player.persistentData.putBoolean(flag, true)
    player.tell(Text.gold('World tier ' + name.charAt(0).toUpperCase() + name.substring(1) + ' unlocked. Press Ctrl+T to switch to it, if you want it harder (better loot).'))
  }
}

PlayerEvents.loggedIn(function (event) { wtuCheck(event.player, event.server) })
PlayerEvents.tick(function (event) {
  if (WTU_now(event.player) % 200 !== 0) return
  wtuCheck(event.player, event.server)
})

// Game time for tick-spaced checks: scripts have no player.age (it is undefined, so "age % n !== 0" skipped every
// tick and this handler never ran; found by the bots 2026-12-16). KubeJS names first, vanilla as fallback.
function WTU_now(p) {
  var l = null
  try { l = p.getLevel() } catch (e) {}
  if (!l) { try { l = p.level() } catch (e) {} }
  if (!l) return 0
  try { if (typeof l.getTime === 'function') return Number(l.getTime()) } catch (e) {}
  try { return Number(l.getGameTime()) } catch (e) {}
  return 0
}
