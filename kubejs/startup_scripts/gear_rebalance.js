// Gear rebalance for items whose stats are hard-coded (no config) (2026-12-13).
// A gear sweep against the tier curves (full set armour+toughness: T0-1 32, T2 33, T3 34, T4 36, T5 38, T6 44, T7 52,
// T8 58; weapon damage: T0 9 ... T3 11 ... T8 22) flagged these well above the tier they really come from.
// Mods with a config were changed there instead (Antarchy, Macabre, Cyclic, Mekanism Tools, Evolved Mekanism,
// Ice and Fire, Adam's Ars Plus). Vanilla ArmorItem ignores default item components, so this uses NeoForge's
// ItemAttributeModifierEvent, which every armour and weapon goes through.
// Each rule scales the ADD_VALUE modifiers of the listed attributes on items whose id starts with the prefix.

var GR_RULES = [
  ['cataclysm:monstrous_helm', { 'generic.armor': 2.0, 'generic.armor_toughness': 1.67 }, 'T6 boss helm (user 2026-12-16 "super weak"): 3/3 -> 6/5'],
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
  ['hbm:cobalt_sword', { 'generic.attack_damage': 0.77 }, 'T0-1 in the graph, so not in the melee tier map; raw 13 rode the curve to ~42: 13 -> 10.2 (~20, the T2 band)'],
  ['hbm:stopsign', { 'generic.attack_damage': 0.625 }, 'T5 tier map: raw 9 placed at ~80; raw 6 places at ~54 (user: 40-60)'],
  ['hbm:sopsign', { 'generic.attack_damage': 0.625 }, 'same as the stop sign'],
  ['hbm:chernobylsign', { 'generic.attack_damage': 0.625 }, 'same as the stop sign'],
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
  ['twilightforest:glass_sword', { 'generic.attack_damage': 0.25 }, 'Aurora Palace chest (T2), one use: 40 (a 260-cap hit) -> 10'],
  // Twilight Forest buff (user 2026-12-16 "buff twilight gear"): its gear is boss-chain loot but sat at vanilla iron/diamond
  // numbers. Swords and axes go to the old-curve total of their tier (DamageCurve then maps them), armour to the set curve.
  // Tiers: Steeleaf T2, Naga/Lich/Ironwood/Knightmetal/Arctic T3, Fiery/Yeti/Phantom T4 (boss order, gate materials).
  ['twilightforest:steeleaf_sword', { 'generic.attack_damage': 1.53 }, 'T2: 7 -> 10.2'],
  ['twilightforest:steeleaf_axe', { 'generic.attack_damage': 1.17 }, 'T2: 10 -> 11.5'],
  ['twilightforest:ironwood_sword', { 'generic.attack_damage': 2.0 }, 'T3: 6 -> 11'],
  ['twilightforest:ironwood_axe', { 'generic.attack_damage': 1.4 }, 'T3: 9 -> 12.2'],
  ['twilightforest:knightmetal_sword', { 'generic.attack_damage': 1.67 }, 'T3: 7 -> 11'],
  ['twilightforest:fiery_sword', { 'generic.attack_damage': 1.71 }, 'T4: 8 -> 13'],
  ['twilightforest:steeleaf_', { 'generic.armor': 1.65 }, 'T2 set: 20/0 -> 33/0'],
  ['twilightforest:ironwood_', { 'generic.armor': 2.0 }, 'T3 set: 16/0 -> 32/0'],
  ['twilightforest:knightmetal_', { 'generic.armor': 1.3, 'generic.armor_toughness': 2.0 }, 'T3 set: 20/4 -> 26/8'],
  ['twilightforest:arctic_', { 'generic.armor': 1.4, 'generic.armor_toughness': 1.3 }, 'T3 set: 16/8 -> 22/10'],
  ['twilightforest:naga_', { 'generic.armor': 1.25, 'generic.armor_toughness': 2.0 }, 'T3 half set: 13/1 -> 16/2'],
  ['twilightforest:phantom_', { 'generic.armor': 1.2 }, 'T4 half set: 11/5 -> 13/5'],
  ['twilightforest:yeti_', { 'generic.armor': 1.2 }, 'T4 set: 20/12 -> 24/12'],
  ['twilightforest:fiery_', { 'generic.armor': 1.25 }, 'T4 set: 24/6 -> 30/6'],
  // Weapon damage audit (2026-12-17, pack_tools/WEAPON_DAMAGE_AUDIT_2026-12-17.md worst problems 1-3 and 6). These run
  // after Macabre's own handler (LOW priority below). lidgazcraft DamageCurve's tier map also holds every one of them
  // to its tier's band; these keep the base number sane where the map can't reach (tooltips, other mods' reads).
  ['macabre:hubris', { 'generic.attack_damage': 0.5 }, 'T5 boss weapon, 2x bossWeaponDamage (now 14.5): 29 -> 15'],
  ['hbm:schrabidium_sword', { 'generic.attack_damage': 0.19 }, 'T5: 76 -> 15'],
  ['hbm:cmb_sword', { 'generic.attack_damage': 0.4 }, 'T5: 36 -> 15'],
  ['hbm:starmetal_sword', { 'generic.attack_damage': 0.56 }, 'T5: 26 -> 15'],
  ['hbm:mese_gavel', { 'generic.attack_damage': 0.06 }, 'T5: 251 -> 15.5'],
  ['hbm:meteorite_sword_baleful', { 'generic.attack_damage': 0.19 }, 'T5: 76 -> 15'],
  ['hbm:meteorite_sword_fused', { 'generic.attack_damage': 0.28 }, 'T5: 51 -> 15'],
  ['hbm:meteorite_sword_irradiated', { 'generic.attack_damage': 0.4 }, 'T5: 36 -> 15'],
  ['hbm:meteorite_sword_bred', { 'generic.attack_damage': 0.47 }, 'T5: 31 -> 15'],
  ['hbm:meteorite_sword_etched', { 'generic.attack_damage': 0.56 }, 'T5: 26 -> 15'],
  ['hbm:meteorite_sword_treated', { 'generic.attack_damage': 0.62 }, 'T5: 23.5 -> 15'],
  ['hbm:meteorite_sword_machined', { 'generic.attack_damage': 0.7 }, 'T5: 21 -> 15'],
  ['hbm:meteorite_sword_alloyed', { 'generic.attack_damage': 0.8 }, 'T5: 18.5 -> 15'],
  ['enigmaticdelicacy:voracious_pan', { 'generic.attack_damage': 0.5 }, 'Abyssal Heart + cursed recipe, T5: 27 -> 14'],
  // Loot pass 2026-12-17: Macabre's Abhorrent gear (top of the Pit ladder, also in Pit ruin loot) sat at Tier 6 in a Tier 4
  // dimension. Brought to the Tier 4 band with the damage audit's factors.
  ['macabre:abhorrent_armor_', { 'generic.armor_toughness': 0.6 }, 'T4 Pit set: 21/24 -> 21/14 (45 -> 35)'],
  ['macabre:abhorrent_sword', { 'generic.attack_damage': 0.75 }, 'T4: 17 -> 13'],
  ['macabre:abhorrent_axe', { 'generic.attack_damage': 0.76 }, 'T4: 20 -> 15.4'],
  ['macabre:abhorrent_mace', { 'generic.attack_damage': 0.76 }, 'T4: 21 -> 16'],
  ['macabre:abhorrent_spear', { 'generic.attack_damage': 0.73 }, 'T4: 18 -> 13'],
  ['macabre:abhorrent_dagger', { 'generic.attack_damage': 0.71 }, 'T4: 15 -> 11']
]
// Macabre dungeon weapons: a hard-coded 23 (MacabreGearRebalance DUNGEON_WEAPON_DAMAGE) on a Tier 4 dimension's loot
var GR_MACABRE_DUNGEON = ['rageblade', 'bonecrusher', 'toothmace', 'fearmonger', 'carver', 'crippler', 'needle',
  'doubleslit', 'sideye', 'moistdrinker', 'gorescythe']
for (var gri = 0; gri < GR_MACABRE_DUNGEON.length; gri++)
  GR_RULES.push(['macabre:' + GR_MACABRE_DUNGEON[gri], { 'generic.attack_damage': 0.55 }, 'T4 Pit dungeon weapon: 23 -> 13'])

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

// LOW priority (2026-12-17): after mods that write their stats in the same event at NORMAL (Macabre's gear ladder),
// whose order against KubeJS isn't fixed; lidgazcraft DamageCurve still runs last (LOWEST).
var GR_ITEM_EVENT = 'net.neoforged.neoforge.event.ItemAttributeModifierEvent'
function grOnItem(event) {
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
      if (String(m.id().getNamespace()).indexOf('apoth') === 0) continue // Apotheosis affixes and gems stay as rolled
      todo.push([en.attribute(), new GR_Modifier(m.id(), Math.round(m.amount() * f * 2) / 2, GR_ADD), en.slot()])
    }
    for (var j = 0; j < todo.length; j++) event.replaceModifier(todo[j][0], todo[j][1], todo[j][2])
  } catch (e) {
    if (grErrors++ < 3) console.error('gear rebalance error: ' + e)
  }
}
try {
  NativeEvents.onEvent(Java.loadClass('net.neoforged.bus.api.EventPriority').LOW, GR_ITEM_EVENT, grOnItem)
} catch (e) {
  console.error('gear rebalance: LOW priority failed (' + e + '), registering at NORMAL')
  NativeEvents.onEvent(GR_ITEM_EVENT, grOnItem)
}
