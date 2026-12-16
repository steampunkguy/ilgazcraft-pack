// Gear rebalance for items whose stats are hard-coded (no config) (2026-12-13).
// A gear sweep against the tier curves (full set armour+toughness: T0-1 32, T2 33, T3 34, T4 36, T5 38, T6 44, T7 52,
// T8 58; weapon damage: T0 9 ... T3 11 ... T8 22) flagged these well above the tier they really come from.
// Mods with a config were changed there instead (Antarchy, Macabre, Cyclic, Mekanism Tools, Evolved Mekanism,
// Ice and Fire, Adam's Ars Plus). Vanilla ArmorItem ignores default item components, so this uses NeoForge's
// ItemAttributeModifierEvent, which every armour and weapon goes through.
// Each rule scales the ADD_VALUE modifiers of the listed attributes on items whose id starts with the prefix.

var GR_RULES = [
  // [id prefix, {attribute path: factor}, why]
  ['l2complements:eternium_', { 'generic.armor_toughness': 0.3 }, 'T1-2, unbreakable: 20/40 -> 20/12'],
  ['l2complements:sculkium_', { 'generic.armor': 0.8, 'generic.armor_toughness': 0.75 }, 'T3 Warden: 30/16 -> 24/12'],
  ['advanced_ae:quantum_', { 'generic.armor_toughness': 0.4 }, 'T5: toughness 10 -> 4 a piece, its cards carry it'],
  ['forbidden_arcanus:tyr_', { 'generic.armor': 0.7 }, 'T3-4: 37/12 -> 26/12'],
  ['skarrier_mobs:tyrant_armor_', { 'generic.armor': 0.75 }, 'T3-4: 31/16 -> 23/16'],
  ['skarrier_mobs:invulnerite_armor_', { 'generic.armor_toughness': 0.75 }, 'T2-3: 24/16 -> 24/12'],
  ['born_in_chaos_v1:dark_metal_armor_', { 'generic.armor_toughness': 0.5 }, 'T2: 24/20 -> 24/10'],
  ['soulscraft_tarnished_legacy:radahn_', { 'generic.armor': 0.8, 'generic.armor_toughness': 0.75 }, 'T0 (mineshaft loot): 25/16 -> 20/12'],
  ['soulscraft_tarnished_legacy:maliketh_', { 'generic.armor_toughness': 0.625 }, 'T2-3: 24/16 -> 24/10'],
  // recipes gated to Tier 3 (2026-12-16): bring both sets to the T3 curve (34)
  ['soulscraft_tarnished_legacy:crucible_', { 'generic.armor_toughness': 0.72 }, 'T3: 24/14 -> 24/10'],
  ['soulscraft_tarnished_legacy:tree_sentinel_', { 'generic.armor_toughness': 0.84 }, 'T3: 24/12 -> 24/10'],
  ['ars_technica:machinaguard_', { 'generic.armor_toughness': 0.5 }, 'T2 mage armour: toughness 4 -> 2 a piece'],
  ['antarchy:blood_gods_blade', { 'generic.attack_damage': 0.46 }, 'T2-3 chest loot: 25 -> 12 damage'],
  // early-weapon leaks (damage audit 2026-12-16): weapons reachable at Tier 0-2 that hit like Tier 3-7
  ['born_in_chaos_v1:darkwarblade', { 'generic.attack_damage': 0.5 }, 'T0 recipe: 20 -> 10'],
  ['born_in_chaos_v1:soulbane', { 'generic.attack_damage': 0.75 }, 'Lord Pumpkinhead drop (T0-1): 12 -> 9'],
  ['born_in_chaos_v1:skullbreaker_hammer', { 'generic.attack_damage': 0.85 }, 'T0 recipe and drops: 11 -> 9.5'],
  ['born_in_chaos_v1:great_reaper_axe', { 'generic.attack_damage': 0.9 }, 'T0: 10 -> 9'],
  ['born_in_chaos_v1:wood_splitter_axe', { 'generic.attack_damage': 0.9 }, 'T0: 10 -> 9'],
  ['iceandfire:dread_knight_sword', { 'generic.attack_damage': 0.75 }, 'Dread Knights (T4 Pit): ~17 -> 13'],
  ['block_factorys_bosses:pirate_saber', { 'generic.attack_damage': 0.75 }, 'pirate drop (T0-1): 12 -> 9'],
  ['irons_spellbooks:keeper_flamberge', { 'generic.attack_damage': 0.8 }, 'Nether Citadel chests (T0-1): 11 -> 9'],
  ['irons_spellbooks:decrepit_scythe', { 'generic.attack_damage': 0.8 }, 'Tyros drop (T0-1): 11 -> 9'],
  ['irons_spellbooks:legionnaire_flamberge', { 'generic.attack_damage': 0.8 }, 'craftable at T0: 11 -> 9'],
  ['irons_spellbooks:hellrazor', { 'generic.attack_damage': 0.75 }, 'craftable at T0: 13 -> 10'],
  ['irons_spellbooks:twilight_gale', { 'generic.attack_damage': 0.75 }, 'craftable at T0: 13 -> 10'],
  ['twilightforest:glass_sword', { 'generic.attack_damage': 0.25 }, 'Aurora Palace chest (T2), one use: 40 (a 260-cap hit) -> 10']
]

var GR_ITEMS = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ITEM
var GR_Modifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
var GR_ADD = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation').ADD_VALUE
var grCache = {} // item id -> rule index, or -1
var grErrors = 0

function grRule(id) {
  var c = grCache[id]
  if (c !== undefined) return c
  c = -1
  for (var i = 0; i < GR_RULES.length; i++) {
    var p = GR_RULES[i][0]
    if (id === p || (p.charAt(p.length - 1) === '_' && id.indexOf(p) === 0)) { c = i; break }
  }
  grCache[id] = c
  return c
}

function grAttrPath(holder) {
  try { return String(holder.unwrapKey().get().location().getPath()) } catch (e) { return '' }
}

NativeEvents.onEvent('net.neoforged.neoforge.event.ItemAttributeModifierEvent', function (event) {
  try {
    var stack = event.getItemStack()
    if (stack.isEmpty()) return
    var r = grRule(String(GR_ITEMS.getKey(stack.getItem())))
    if (r < 0) return
    var factors = GR_RULES[r][1]
    var list = event.getModifiers()
    var todo = []
    for (var i = 0; i < list.size(); i++) {
      var en = list.get(i)
      var f = factors[grAttrPath(en.attribute())]
      var m = en.modifier()
      if (f === undefined || m.operation() !== GR_ADD) continue
      todo.push([en.attribute(), new GR_Modifier(m.id(), Math.round(m.amount() * f * 2) / 2, GR_ADD), en.slot()])
    }
    for (var j = 0; j < todo.length; j++) event.replaceModifier(todo[j][0], todo[j][1], todo[j][2])
  } catch (e) {
    if (grErrors++ < 3) console.error('gear rebalance error: ' + e)
  }
})
