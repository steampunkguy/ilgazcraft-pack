// Relic tier locks (2026-12-19, user: "you can still use Tier 4 relics at Tier 3"). Relics were tiered only by where
// they show up in chests (pack_tools/relic_loot.py, morerelics_late.py), so one found or traded early just worked.
// Now a relic needs its tier stage (tier_N, set in server_scripts/tier_locks.js the first time a player holds a Tier N
// material):
//  - Curios won't take it into a slot (CurioCanEquipEvent, both sides).
//  - Every 2 s the server takes a too-high relic that is already worn back out of its slot into the inventory
//    (dropped at the feet if the inventory is full), with a message.
//  - Right-click use is cancelled (held relics such as the Magic Mirror, Space Dissector and Ender's Hand).
// Tiers: relic_loot.py's MOVEMENT and STRONG, the Tier 6 toml-placed More Relics, and the Forge-crafted ones from
// tier_tooltips.js LATE_TIERS. Relics not listed (the mod's own chests everywhere) stay open.
// Tooltips: client_scripts/relic_tier_tooltips.js reads global.RELIC_TIERS.

var RT = {
  'relics:rage_glove': 2, 'relics:shadow_glaive': 2,
  'relics:springy_boot': 3, 'relics:ice_skates': 3, 'relics:amphibian_boot': 3, 'relics:roller_skates': 3,
  'relics:aqua_walker': 3, 'relics:magma_walker': 3,
  'relics:elytra_booster': 4, 'relics:phantom_boot': 4,
  'relics:magic_mirror': 5, 'relics:space_dissector': 5, 'relics:enders_hand': 5, 'relics:holy_locket': 5,
  'morerelics:biojoint': 6, 'morerelics:bionic_eye': 6, 'morerelics:vertebrax': 6, 'morerelics:shieldweave_cape': 6,
  'morerelics:runic_plate': 6, 'morerelics:crown_of_the_legend': 6, 'morerelics:thermoseismic_heart': 6,
  'morerelics:swiftedge': 6, 'morerelics:gravitum_strider': 6, 'morerelics:guts_orb': 6,
  'morerelics:twin_fangs': 6, 'morerelics:epoch_apple': 6, 'morerelics:homesick': 6,
  'morerelics:opal_necklace': 7, 'morerelics:whims_of_fate': 7, 'morerelics:gravitum_glove': 7,
  'morerelics:mass_gauntlet': 8, 'morerelics:tyrant_mask': 8, 'morerelics:king_crimson': 8,
  'morerelics:slumbering_amulet': 8, 'morerelics:whispering_amulet': 8, 'morerelics:made_in_heaven': 8,
  'morerelics:converging_orb': 8, 'morerelics:wonder_of_u': 8,
  // 2026-12-20 (user: "some relics still work even if you're the wrong tier like wing of wild stalker"): the two
  // Reliquified addons had no tiers at all. Tiered by what they do, on the same scale: flight 4 (like the Elytra
  // Booster), cheat-death / phasing / the Lich Crown 5, strong combat 4, utility and early combat 2-3.
  // The Twilight crown gems and broken charms are inlay parts, not worn relics, so they stay open.
  'reliquified_ars_nouveau:wing_of_the_wild_stalker': 4, 'reliquified_ars_nouveau:whirling_broom': 4,
  'reliquified_ars_nouveau:whirlisprig_petals': 3,
  'reliquified_ars_nouveau:ring_of_the_spectral_walker': 5, 'reliquified_ars_nouveau:ring_of_last_will': 5,
  'reliquified_ars_nouveau:cloak_of_concealment': 4, 'reliquified_ars_nouveau:archmage_glove': 4,
  'reliquified_ars_nouveau:emblem_of_devotion': 4,
  'reliquified_ars_nouveau:quantum_bubble': 3, 'reliquified_ars_nouveau:illusionists_mantle': 3,
  'reliquified_ars_nouveau:emblem_of_assault': 3, 'reliquified_ars_nouveau:emblem_of_defense': 3,
  'reliquified_ars_nouveau:ballistarian_bracer': 3, 'reliquified_ars_nouveau:horn_of_the_wild_hunter': 3,
  'reliquified_ars_nouveau:spiked_cloak': 3,
  'reliquified_ars_nouveau:mana_ring': 2, 'reliquified_ars_nouveau:ring_of_thrift': 2,
  'reliquified_ars_nouveau:flaming_bracer': 2, 'reliquified_ars_nouveau:architects_staff': 2,
  'reliquified_twilight_forest:lich_crown': 5,
  'reliquified_twilight_forest:hydra_heart': 4, 'reliquified_twilight_forest:twilight_feather': 4,
  'reliquified_twilight_forest:giant_glove': 4, 'reliquified_twilight_forest:parasite_116': 4,
  'reliquified_twilight_forest:minotaur_hoof': 3, 'reliquified_twilight_forest:parasite_115': 3,
  'reliquified_twilight_forest:charm_backpack': 3, 'reliquified_twilight_forest:steel_cape': 3,
  'reliquified_twilight_forest:scaled_cloak': 3, 'reliquified_twilight_forest:invisibility_cloak': 3,
  'reliquified_twilight_forest:thorn_crown': 3, 'reliquified_twilight_forest:chromatic_cloak': 3,
  'reliquified_twilight_forest:goblin_nose': 2, 'reliquified_twilight_forest:deer_antler': 2,
  'reliquified_twilight_forest:firefly_queen': 2, 'reliquified_twilight_forest:cicada_bottle': 2,
  'reliquified_twilight_forest:maple_syrup_bottle': 2
}
global.RELIC_TIERS = RT

var RT_TriState = Java.loadClass('net.neoforged.neoforge.common.util.TriState')
var RT_CuriosApi = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
var RT_Items = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ITEM
var RT_ItemStack = Java.loadClass('net.minecraft.world.item.ItemStack')
var RT_Component = Java.loadClass('net.minecraft.network.chat.Component')
var RT_PLAYER_TYPE = Java.loadClass('net.minecraft.world.entity.EntityType').PLAYER

function rtTier(stack) {
  try { return RT[String(RT_Items.getKey(stack.getItem()))] || 0 } catch (e) { return 0 }
}
function rtLocked(player, tier) {
  if (tier < 2) return false
  try { if (player.isCreative()) return false } catch (e) {}
  try { return !player.stages.has('tier_' + tier) } catch (e) { return false }   // unknown: never lock by mistake
}
function rtTell(player, stack, tier) {
  try {
    player.displayClientMessage(RT_Component.literal('§c' + stack.getHoverName().getString() + ' needs Tier ' + tier +
      '. Hold any Tier ' + tier + ' material once to unlock it.'), false)
  } catch (e) {}
}

NativeEvents.onEvent('top.theillusivec4.curios.api.event.CurioCanEquipEvent', function (event) {
  try {
    var tier = rtTier(event.getStack())
    if (!tier) return
    var who = event.getSlotContext().entity()
    if (who && who.getType() === RT_PLAYER_TYPE && rtLocked(who, tier)) event.setEquipResult(RT_TriState.FALSE)
  } catch (e) { console.warn('relic_tiers equip: ' + e) }
})

NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem', function (event) {
  try {
    var stack = event.getItemStack(), tier = rtTier(stack)
    if (!tier || !rtLocked(event.getEntity(), tier)) return
    if (!event.getLevel().isClientSide()) rtTell(event.getEntity(), stack, tier)
    event.setCanceled(true)
  } catch (e) { console.warn('relic_tiers use: ' + e) }
})

// already worn: back to the inventory
// (2026-12-19, tested on the boot-test server: "p.level()" throws in Rhino ("not a function, it is object": KubeJS
// shows it as a property), so does the level's getGameTime(), and Curios' findCurios(function) is ambiguous between its
// overloads, so the first version warned every tick for every player and never took anything off. It now spaces the
// check by the player's own tickCount, walks the slot handlers itself, and logs a failure once, not every tick.)
var RT_wornWarned = false
NativeEvents.onEvent('net.neoforged.neoforge.event.tick.PlayerTickEvent$Post', function (event) {
  var p = event.getEntity()
  try {
    var lvl = p.level
    if (typeof lvl === 'function') lvl = p.level()
    if (lvl.isClientSide() || Number(p.tickCount) % 40 !== 0) return
    var inv = RT_CuriosApi.getCuriosInventory(p)
    if (!inv.isPresent()) return
    var handlers = inv.get().getCurios().values().toArray()
    for (var h = 0; h < handlers.length; h++) {
      var stacks = handlers[h].getStacks()
      for (var i = 0; i < stacks.getSlots(); i++) {
        var stack = stacks.getStackInSlot(i), tier = rtTier(stack)
        if (!tier || !rtLocked(p, tier)) continue
        var copy = stack.copy()
        stacks.setStackInSlot(i, RT_ItemStack.EMPTY)
        if (!p.getInventory().add(copy)) p.drop(copy, false)
        rtTell(p, copy, tier)
      }
    }
  } catch (e) {
    if (!RT_wornWarned) console.warn('relic_tiers worn: ' + e)
    RT_wornWarned = true
  }
})
