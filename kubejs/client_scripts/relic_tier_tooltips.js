// Relic tier tooltips (2026-12-19): the tiers live in startup_scripts/relic_tiers.js (global.RELIC_TIERS).
var RTT_ITEMS = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ITEM
var RTT_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')

ItemEvents.modifyTooltips(function (event) {
  var tiers = global.RELIC_TIERS || {}
  Object.keys(tiers).forEach(function (id) {
    try {
      if (!RTT_ITEMS.containsKey(RTT_RL.parse(id))) return
      var t = tiers[id]
      event.add(id, [Text.gold('Tier ' + t + ': wearable once you have held a Tier ' + t + ' material')])
    } catch (e) {}
  })
})
