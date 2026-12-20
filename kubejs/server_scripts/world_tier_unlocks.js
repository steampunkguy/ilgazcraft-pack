// Apotheosis world tiers follow the pack's tiers (2026-12-13; planned in PROGRESSION_DRAFT row 10, Nameless asked
// "has world tiers been reworked"): Frontier at Tier 2, Ascent at Tier 4, Summit at Tier 5, Pinnacle at Tier 7.
// Apotheosis unlocks a world tier when its advancement apotheosis:progression/<tier> is done. Those advancements are
// overridden in kubejs/data/apotheosis/advancement/progression/ with an impossible criterion (no more gear-set / boss
// requirements), and this script grants them once the player has the matching tier stage (tier_locks.js gives the
// stages). Haven stays Apotheosis' own. Unlocking only makes a tier selectable (Ctrl+T); nobody is moved up by force.

var WTU_TIERS = [['frontier', 2], ['ascent', 4], ['summit', 5], ['pinnacle', 7]]

// Skipping tiers (NamelessIllega1, 2026-12-16: "if you skip tiers in the quests, the world tiers stay bugged ... you get
// stuck at the one you were at"): Path quests give one tier stage each, so a skipped quest left a gap (tier_5 without
// tier_4) and the exact-stage check below never unlocked the tiers after it. Now the highest stage held fills in every
// stage under it, a world tier unlocks for any stage at or above its own, and the grant is repeated every check (a
// no-op once done), so a grant that failed once can't leave the flag set and the tier locked for good.
function wtuHighest(player) {
  for (var t = 9; t >= 2; t--) if (player.stages.has('tier_' + t)) return t
  return 1
}

// The grant (2026-12-19, steampunk_guy: "why are world tiers not going up when we tier up"): it used to run
// "advancement grant <uuid> only ...", which 1.21 refuses ("Only players may be affected by this command, but the
// provided selector includes entities": a UUID is an entity selector), and runCommandSilent hid that, so nobody on the
// server got a world tier while the chat still said "unlocked". Now the advancement's own criterion is awarded
// directly. award() is true only when it newly completes, so the message comes once per tier, also for players whose
// old flag says "unlocked" but who never got the tier.
var WTU_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var WTU_warned = {}

function wtuGrant(player, server, name) {
  var holder = server.getAdvancements().get(WTU_RL.parse('apotheosis:progression/' + name))
  if (holder == null) {
    if (!WTU_warned[name]) console.warn('world_tier_unlocks: advancement apotheosis:progression/' + name + ' not found')
    WTU_warned[name] = true
    return false
  }
  return player.getAdvancements().award(holder, 'pack_tier')
}

function wtuCheck(player, server) {
  var top = wtuHighest(player)
  for (var t = 2; t < top; t++) if (!player.stages.has('tier_' + t)) player.stages.add('tier_' + t)
  for (var i = 0; i < WTU_TIERS.length; i++) {
    var name = WTU_TIERS[i][0], tier = WTU_TIERS[i][1]
    if (top < tier) break
    if (!wtuGrant(player, server, name)) continue
    player.persistentData.putBoolean('packtweaks_world_tier_' + name, true)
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
