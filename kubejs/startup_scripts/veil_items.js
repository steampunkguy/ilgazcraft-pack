// The Veil's key (2026-12-12): right-click to travel to the magic dimension packtweaks:the_veil, and again inside it to
// go back to where you came from. Logic in server_scripts/veil.js; the name is in kubejs/assets/packtweaks/lang/en_us.json
// (item.packtweaks.veil_key), so renaming the dimension needs no script change. Recipe:
// kubejs/data/packtweaks/recipe/veil_key.json (any Tier 2 magic metal, #packtweaks:veil_key_metals).
StartupEvents.registry('item', function (event) {
  event.create('packtweaks:veil_key')
    .texture('minecraft:item/echo_shard')
    .color(0, 0xB48CFF)
    .glow(true)
    .maxStackSize(1)
    .rarity('rare')
})
