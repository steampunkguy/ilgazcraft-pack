// PvP is on everywhere, claims included (FTB Chunks pvp_mode "always", steampunk_guy 2026-12-17), but players can't
// hurt the server's Claude bots: "just not for us damaging the bots". Covers melee, projectiles, guns and spells
// (anything whose source traces back to a player). Mobs still hurt them.
var BPS_BOTS = ['claude', 'claude2', 'claude3']
function bpsIsBot(e) {
  try { return e && e.isPlayer() && BPS_BOTS.indexOf(String(e.username).toLowerCase()) >= 0 } catch (x) { return false }
}
EntityEvents.beforeHurt(function (event) {
  var victim = event.entity
  if (!bpsIsBot(victim)) return
  var attacker = null
  try { attacker = event.source.actual } catch (x) {}
  if (!attacker) { try { attacker = event.source.immediate } catch (x) {} }
  if (attacker && attacker.isPlayer() && !bpsIsBot(attacker)) event.cancel()
})
