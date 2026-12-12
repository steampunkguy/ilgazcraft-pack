// Mythic Gateway sigils (2026-12-08). Each Mythic Gateway (kubejs/data/packtweaks/gateways/mythic/) gives its sigil
// once a team clears wave 10. Nothing else makes them: the "Bragging Rights" chapter checks for them.
var MY_NAMES = ['', 'I', 'II', 'III']
var MY_COLORS = [0, 0xC9A227, 0x3FA7D6, 0xB33CE0]
var MY_TIERS = [0, 3, 5, 7]
StartupEvents.registry('item', function (event) {
  for (var n = 1; n <= 3; n++) {
    event.create('packtweaks:mythic_sigil_' + n)
      .displayName('Mythic Sigil ' + MY_NAMES[n])
      .texture('minecraft:item/nether_star')
      .color(0, MY_COLORS[n])
      .glow(true)
      .maxStackSize(16)
      .rarity(n >= 3 ? 'epic' : 'rare')
      .tooltip('Proof that you held a Tier ' + MY_TIERS[n] + ' Mythic Gateway through wave 10.')
  }
})
