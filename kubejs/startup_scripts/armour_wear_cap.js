// Player armour loses at most 3 durability per piece per hit (2026-12-24, user: "the armours break realy fast").
// Vanilla wears every worn piece by a quarter of the hit's damage before armour. Mob damage grows with the tiers here,
// so a 40 damage hit cost 10 durability a piece. Small hits (up to 12 damage) wear as before, damage taken is
// unchanged, and Unbreaking still applies afterwards. Mobs' armour is untouched, and so is anything that eats
// durability without this event (L2Hostility's Erosion). Runs at LOWEST so it sees the other mods' changes.
var AWC_MAX = 3
var AWC_FAILED = false
try {
  NativeEvents.onEvent(Java.loadClass('net.neoforged.bus.api.EventPriority').LOWEST, 'net.neoforged.neoforge.event.entity.living.ArmorHurtEvent', function (event) {
    try {
      var target = event.getEntity()
      if (!target || !target.isPlayer()) return
      var slots = event.getArmorMap().keySet().toArray()
      for (var i = 0; i < slots.length; i++)
        if (event.getNewDamage(slots[i]) > AWC_MAX) event.setNewDamage(slots[i], AWC_MAX)
    } catch (e) {
      if (!AWC_FAILED) { AWC_FAILED = true; console.error('[packtweaks] armour wear cap error (now silent): ' + e) }
    }
  })
} catch (e) {
  console.error('[packtweaks] armour wear cap not registered: ' + e)
}
