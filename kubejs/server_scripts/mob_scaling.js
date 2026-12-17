// Mob health follows progression (2026-12-09, user: "we don't want to be one-shotting everything").
// When a hostile mob spawns, its max health is raised by the highest of:
//   - the tier of the dimension it's in (tier-locked dimensions, copy of tinkers_leveling.js TKL_DIM_TIERS),
//   - the nearest player's tier within MS_RANGE blocks: max of tier stage, gear and playtime (msPlayerTier),
//   - past the earth map, a distance tier (msOffMapTier),
//   - in the Veil (packtweaks:the_veil, the magic dimension), the tier of the biome it spawns in (msVeilTier; the table
//     is VEIL_BIOME_TIERS in veil.js, 2026-12-12, user: difficulty by biome).
// Health x (1 + MS_PER_TIER per tier above 1): T2 x1.3, T3 x1.6, T4 x1.9, T5 x2.2, T6 x2.5, T7 x2.8, T8 x3.1.
// Attack damage x (1 + MS_DMG_PER_TIER per tier above 1): T2 x1.2 ... T8 x2.4 (added 2026-12-09: health alone left
// late mobs harmless against Protection 5+, Apotheosis armor affixes and gems).
// Tier 0-1 stays vanilla, so the start is still easy. Apotheosis world tiers stack on top of this.
// Bosses scale too (2026-12-12, user: "are bosses and mobs buffed enough to not make it too easy? accounting for apoth,
// tinker and the gear buff"): before, they were skipped, so a boss hit as hard against Tier 8 Tinkers/Apotheosis gear
// as against iron. The minimum fight length (startup_scripts/combat_rules.js) still applies on top.
// Damage the attribute can't reach (arrows, spells, explosions, boss abilities) is scaled by the same factor in
// startup_scripts/combat_rules.js, which reads this mob's packtweaks:tier_health modifier.
// The modifier is saved with the mob, so it is applied once (reloaded chunks keep it, no double scaling).

var MS_PER_TIER = 0.3
// Exponential weapons (2026-12-14, user: strongest tools ~200 damage): weapon damage now grows ~1.47x a tier
// (lidgazcraft DamageCurve.java: T3 29, T5 62, T8 200). Health grows by the same extra factor on top of the old
// x(1 + 0.3 per tier), as a second modifier (packtweaks:tier_health_exp, multiplies the total), so fights keep their
// length. Copy of DamageCurve.RATIO: new curve / old curve per tier.
var MS_EXP_RATIO = [1, 1.4, 1.92, 2.62, 3.26, 4.17, 5.42, 6.96, 9.09]
// Weapon damage back on the old scale for the gear score (DamageCurve.inverse), or one T5 sword would read as T8.
var MS_OLD_CURVE = [9, 9.5, 10.2, 11, 13, 15, 17, 19.5, 22]
var MS_CURVE_R = Math.pow(200 / 9, 1 / 8)
function msOldDamage(d) {
  if (d <= 9) return d
  var t = Math.log(d / 9) / Math.log(MS_CURVE_R)
  if (t >= 8) return 22 + (t - 8) * 2.5
  var i = Math.floor(t)
  return MS_OLD_CURVE[i] + (t - i) * (MS_OLD_CURVE[i + 1] - MS_OLD_CURVE[i])
}
var MS_DMG_PER_TIER = 0.2
// Boss armour (2026-12-16, user: "should we increase boss armour not just health? so armour shred and what not becomes
// useful"): bosses get +MS_BOSS_ARMOR armour and +MS_BOSS_TOUGH toughness per tier above 1 (T8: +21 / +14). Against
// ~200-damage hits vanilla armour cuts armour/5 x 4%, so a T8 boss shrugs off ~20-25% until it's shredded or pierced.
var MS_BOSS_ARMOR = 3, MS_BOSS_TOUGH = 2
var MS_ARMOR_ID = null, MS_TOUGH_ID = null
// Mob armour and Protection gear (2026-12-17, user: "give enemies up to 100 armour and add more protection enchanted
// enemies as you level up"). Every scaled mob gets MS_TIER_ARMOR[tier] armour (Tier 8: 100). With Apothic's armour
// formula (damage taken = a / (a + armour + toughness), a = 10, or 10 + (hit - 20) / 2 above 20) a curve-sized hit
// loses about 30-50%, which Armor Shred / Pierce cut back down. Humanoid mobs also roll MS_PROT_CHANCE[tier] to wear
// a full set (iron T2-3, diamond T4-5, netherite T6+) with Protection MS_PROT_LEVEL[tier] on every piece; that gear
// never drops (no free netherite).
var MS_TIER_ARMOR = [0, 0, 4, 8, 15, 25, 40, 65, 100]
var MS_PROT_CHANCE = [0, 0, 0.15, 0.2, 0.25, 0.35, 0.45, 0.55, 0.65]
var MS_PROT_LEVEL = [0, 0, 1, 2, 2, 3, 4, 5, 6]
var MS_TIER_ARMOR_ID = null   // set on first use: MS_RL is defined further down
var MS_GEARED = { 'minecraft:zombie': 1, 'minecraft:husk': 1, 'minecraft:drowned': 1, 'minecraft:zombie_villager': 1,
  'minecraft:skeleton': 1, 'minecraft:stray': 1, 'minecraft:bogged': 1, 'minecraft:wither_skeleton': 1,
  'minecraft:zombified_piglin': 1, 'minecraft:piglin': 1, 'minecraft:piglin_brute': 1, 'minecraft:vindicator': 1,
  'minecraft:pillager': 1 }
var MS_EquipmentSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
var MS_ResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
var MS_PROT = null
function msProtection(level) {
  if (MS_PROT == null) {
    var reg = level.registryAccess().registryOrThrow(MS_Registries.ENCHANTMENT)
    MS_PROT = reg.getHolderOrThrow(MS_ResourceKey.create(MS_Registries.ENCHANTMENT, MS_RL.parse('minecraft:protection')))
  }
  return MS_PROT
}
function msGear(entity, level, tier) {
  var t = Math.min(8, tier)
  var id = String(MS_BuiltIn.ENTITY_TYPE.getKey(entity.getType()))
  if (!MS_GEARED[id] || Math.random() >= MS_PROT_CHANCE[t]) return
  var mat = t >= 6 ? 'netherite' : (t >= 4 ? 'diamond' : 'iron')
  var prot = msProtection(level)
  var slots = [[MS_EquipmentSlot.HEAD, 'helmet'], [MS_EquipmentSlot.CHEST, 'chestplate'],
               [MS_EquipmentSlot.LEGS, 'leggings'], [MS_EquipmentSlot.FEET, 'boots']]
  slots.forEach(function (sl) {
    var stack = entity.getItemBySlot(sl[0])
    if (stack.isEmpty()) {
      stack = Item.of('minecraft:' + mat + '_' + sl[1])
      entity.setItemSlot(sl[0], stack)
      entity.setDropChance(sl[0], 0)
      stack = entity.getItemBySlot(sl[0])
    }
    stack.enchant(prot, MS_PROT_LEVEL[t])
  })
}
// Damage audit (2026-12-16, user: "raise mob damage scaling from T5 so ordinary mobs still matter": health grew x28 by
// Tier 8 but damage only x2.4, so from Tier 5 common mobs dealt 1-5 through armour). Damage factor per tier, from Tier 5
// steeper: T2 x1.3 ... T5 x3.2, T8 x10. L2 Hostility's level floors came off Cataclysm and BOMD bosses at the same time
// (kubejs/data/*/l2hostility_config), so bosses land about where they were and get this curve instead.
// Copied in startup_scripts/combat_rules.js (CR_DMG_FACTOR) for hits the attribute can't reach.
var MS_DMG_FACTOR = [1, 1, 1.3, 1.7, 2.3, 3.2, 4.5, 6.5, 10]
// Boss balance audit (2026-12-17, pack_tools/BOSS_BALANCE_AUDIT_2026-12-17.md): bosses (packtweaks:bosses) get a gentler
// damage curve than ordinary mobs, so a base-12 boss needs ~12 geared hits to kill you at every tier instead of 4-5 at
// T5 and 2 at T8. Ordinary mobs keep MS_DMG_FACTOR. Copied in startup_scripts/combat_rules.js (CR_BOSS_DMG_FACTOR).
var MS_BOSS_DMG_FACTOR = [1, 1, 1.25, 1.5, 1.8, 2.1, 2.5, 2.9, 3.4]
// A boss is scaled at least at the tier of what it drops, so an under-geared player meets the real fight.
var MS_BOSS_MIN_TIER = {
  'cataclysm:ignis': 5, 'cataclysm:netherite_monstrosity': 5, 'cataclysm:ender_guardian': 5,
  'cataclysm:the_harbinger': 6, 'cataclysm:the_leviathan': 6, 'cataclysm:ancient_remnant': 6,
  'cataclysm:maledictus': 7, 'cataclysm:scylla': 7, 'antarchy:king': 6, 'antarchy:queen': 6,
  'iceandfire:fire_dragon': 4, 'iceandfire:ice_dragon': 4, 'iceandfire:lightning_dragon': 4,
  'botania:doppleganger': 4, 'draconicevolution:draconic_guardian': 8, 'block_factorys_bosses:infernal_dragon': 7 }
// Bosses whose mods have no health/attack config (same audit): fixed multipliers on spawn, before tier scaling.
var MS_BOSS_HP_FIX = { 'irons_spellbooks:dead_king': 0.6, 'ars_nouveau:wilden_boss': 0.3, 'irons_spellbooks:fire_boss': 0.35,
  'witchery:death': 0.5, 'born_in_chaos_v1:lord_pumpkinhead': 0.4, 'born_in_chaos_v1:lord_pumpkinhead_withouta_horse': 0.4,
  'born_in_chaos_v1:lord_pumpkinhead_head': 0.4 }
var MS_BOSS_ATK_FIX = { 'nuclearcraft:feral_ghoul_boss': 0.7 }
var MS_HP_FIX_ID = null, MS_ATK_FIX_ID = null
// Mobs that aren't Enemy but fight like one: the pack's scaling skipped them (all Ice and Fire dragons, the Macabre
// Pit bosses and its ~90 day variants, Mowzie's Sculptor, the Gaia Guardian). Bosses (packtweaks:bosses, c:bosses),
// MONSTER-category mobs, and these ids/namespaces now scale too.
var MS_EXTRA_IDS = { 'iceandfire:fire_dragon': 1, 'iceandfire:ice_dragon': 1, 'iceandfire:lightning_dragon': 1,
  'iceandfire:sea_serpent': 1, 'iceandfire:cyclops': 1, 'mowziesmobs:sculptor': 1, 'botania:doppleganger': 1 }
var MS_EXTRA_NS = { 'macabre': 1 }
var MS_MONSTER = Java.loadClass('net.minecraft.world.entity.MobCategory').MONSTER
var MS_RANGE = 64
var MS_DIM_TIERS = {
  'twilightforest:twilight_forest': 2, 'undergarden:undergarden': 3, 'deeperdarker:otherside': 3,
  'eternal_starlight:starlight': 6, 'nuclearcraft:wasteland': 5, 'thaumaturge_tinkerer:bedrock': 5,
  'mahoutsukai:reality_marble': 6, 'thaumaturge:outer_lands': 6, 'macabre:the_pit': 4, 'macabre:limbo': 4,
  'ntmspace:orbit': 5, 'ntmspace:mun': 5, 'ntmspace:minmus': 5, 'ntmspace:duna': 6, 'ntmspace:ike': 6, 'ntmspace:moho': 6,
  'ntmspace:eve': 7, 'ntmspace:dres': 7, 'ntmspace:laythe': 7, 'ntmspace:tekto': 7, 'ntmspace:thatmo': 7,
  'packtweaks:the_veil': 2
}
var MS_NS_TIERS = { 'ntmspace': 7, 'infinity': 7, 'antarchy': 2 }

var MS_Enemy = Java.loadClass('net.minecraft.world.entity.monster.Enemy')
var MS_Attributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
var MS_Modifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
var MS_Op = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
var MS_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var MS_Stats = Java.loadClass('net.minecraft.stats.Stats')
var MS_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var MS_Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var MS_ID = MS_RL.parse('packtweaks:tier_health')
var MS_DMG_ID = MS_RL.parse('packtweaks:tier_damage')
var MS_EXP_ID = MS_RL.parse('packtweaks:tier_health_exp')
var MS_BOSSES = MS_TagKey.create(MS_Registries.ENTITY_TYPE, MS_RL.parse('packtweaks:bosses'))
var MS_C_BOSSES = MS_TagKey.create(MS_Registries.ENTITY_TYPE, MS_RL.parse('c:bosses'))
// Boss tag members by id (2026-12-16): read from the registry instead of calling is(tag), whose overloads
// (TagKey/ResourceLocation/...) KubeJS's Rhino can resolve to the ResourceLocation one and throw on every call.
var MS_BOSS_IDS = null
function msBossIds() {
  if (MS_BOSS_IDS != null && MS_BOSS_IDS.n > 0) return MS_BOSS_IDS.ids
  var reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
  var ids = {}, n = 0;
  [MS_BOSSES, MS_C_BOSSES].forEach(function (tag) {
    var it = reg.getTagOrEmpty(tag).iterator()
    while (it.hasNext()) { ids[String(it.next().unwrapKey().get().location())] = true; n++ }
  });
  MS_BOSS_IDS = { ids: ids, n: n }
  return ids
}

var MS_WARNED = {}
function msWarn(key, e) {
  if (MS_WARNED[key]) return
  MS_WARNED[key] = true
  console.error('[packtweaks] mob scaling "' + key + '" failed and will be skipped silently from now on: ' + e)
}

// Player difficulty (2026-12-10, user: "make players' playtime/gear the main thing that affects difficulty"):
// the highest of the player's progression tier stage, a gear tier and a playtime tier.
// Gear score = armor + armor toughness + attack damage (attributes, so held weapon and all modifiers count).
// Iron kit ~21 -> T2, diamond ~35 -> T3, netherite ~40 -> T4, then modded gear climbs to T8 at 140+.
var MS_GEAR_STEPS = [[20, 2], [30, 3], [40, 4], [55, 5], [75, 6], [100, 7], [140, 8]]
// Playtime: T2 after 10 hours, then one tier per 60 hours (T8 at 370 h; the pack is paced for ~500 h).
var MS_TIME_START_H = 10, MS_TIME_STEP_H = 60
// L2 Hostility's distance-from-spawn levels are off (config/l2configs/l2hostility-server.toml distanceFactor 0):
// the earth map is ~140,000 blocks wide, so that scaling made the far side of the world brutal for no reason.
// Past the earth map (x -69,952..70,080, z -10,656..58,560, + 6,000 blocks of fade into vanilla) the old idea comes
// back: tier 3, +1 per 4,000 blocks further out.
var MS_MAP = { x0: -69952 - 6000, x1: 70080 + 6000, z0: -10656 - 6000, z1: 58560 + 6000 }

function msGearTier(player) {
  try {
    var score = player.getAttributeValue(MS_Attributes.ARMOR) + player.getAttributeValue(MS_Attributes.ARMOR_TOUGHNESS)
      + msOldDamage(player.getAttributeValue(MS_Attributes.ATTACK_DAMAGE))
    // extra max health (Spice of Life, heart canisters, set bonuses, class stats) counts at half weight (2026-12-12):
    // every 2 health above the normal 20 adds 1 point, so +20 hearts of food variety is about one or two tiers
    score += Math.max(0, player.getAttributeValue(MS_Attributes.MAX_HEALTH) - 20) / 2
    var t = 0
    for (var i = 0; i < MS_GEAR_STEPS.length; i++) if (score >= MS_GEAR_STEPS[i][0]) t = MS_GEAR_STEPS[i][1]
    return t
  } catch (e) { msWarn('gear', e) }
  return 0
}

function msTimeTier(player) {
  try {
    var ticks = 0
    try { ticks = player.stats.getPlayTime() } catch (x) {
      ticks = player.getStats().getValue(MS_Stats.CUSTOM.get(MS_Stats.PLAY_TIME))
    }
    var hours = ticks / 72000
    if (hours < MS_TIME_START_H) return 0
    return Math.min(8, 2 + Math.floor((hours - MS_TIME_START_H) / MS_TIME_STEP_H))
  } catch (e) { msWarn('playtime', e) }
  return 0
}

function msPlayerTier(player) {
  var t = 0
  try {
    for (var s = 8; s >= 1; s--) if (player.stages.has('tier_' + s)) { t = s; break }
  } catch (e) { msWarn('stages', e) }
  // Gear may lift the tier at most one above the progression stage (2026-12-17, user: "Yes, cap it", after a friend
  // still in Tier 1 met ~50-health mobs: an iron kit alone counted as Tier 2, x1.8 health, before any progress).
  return Math.max(t, Math.min(msGearTier(player), t + 1), msTimeTier(player))
}

function msOffMapTier(entity, level) {
  try {
    if (String(level.getDimension()) !== 'minecraft:overworld') return 0
    var x = entity.x, z = entity.z
    var dx = Math.max(MS_MAP.x0 - x, 0, x - MS_MAP.x1), dz = Math.max(MS_MAP.z0 - z, 0, z - MS_MAP.z1)
    var d = Math.sqrt(dx * dx + dz * dz)
    if (d <= 0) return 0
    return Math.min(8, 3 + Math.floor(d / 4000))
  } catch (e) { msWarn('off map', e) }
  return 0
}

// The Veil: the tier of the biome at the mob (veilBiomeTier and VEIL_DIM live in veil.js).
function msVeilTier(entity, level) {
  try {
    if (typeof veilBiomeTier !== 'function') return 0
    if (String(level.getDimension()) !== VEIL_DIM) return 0
    return veilBiomeTier(level, entity.x, entity.y, entity.z)
  } catch (e) { msWarn('veil biome', e) }
  return 0
}

function msDimTier(level) {
  try {
    var id = String(level.getDimension())
    return MS_DIM_TIERS[id] || MS_NS_TIERS[id.split(':')[0]] || 0
  } catch (e) { msWarn('dimension', e) }
  return 0
}

function msNearestPlayerTier(entity, level) {
  var best = null, bestD = MS_RANGE
  try {
    level.getPlayers().forEach(function (p) {
      // call it on the player: some modded entities (e.g. the Mimic) lack KubeJS's distanceToEntity (2026-12-12)
      var d
      try { d = p.distanceToEntity(entity) } catch (x) {
        var dx = p.getX() - entity.getX(), dy = p.getY() - entity.getY(), dz = p.getZ() - entity.getZ()
        d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      }
      if (d <= bestD) { bestD = d; best = p }
    })
  } catch (e) { msWarn('players', e) }
  return best ? msPlayerTier(best) : 0
}

function msFightsLikeEnemy(entity) {
  try {
    if (entity.isTame && entity.isTame()) return false // a player's dragon
    var type = entity.getEntityType ? entity.getEntityType() : entity.getType()
    var id = String(type.builtInRegistryHolder().key().location())
    if (MS_EXTRA_IDS[id] || MS_EXTRA_NS[id.split(':')[0]]) return true
    if (type.getCategory() == MS_MONSTER) return true
  } catch (e) { msWarn('extra kinds', e) }
  return msIsBoss(entity)
}

function msEntityId(entity) {
  try {
    var type = entity.getEntityType ? entity.getEntityType() : null
    if (type != null) return String(type.builtInRegistryHolder().key().location())
  } catch (e) { msWarn('entity id', e) }
  return ''
}

function msIsBoss(entity) {
  try {
    var type = entity.getEntityType ? entity.getEntityType() : null
    if (type == null) return false
    return msBossIds()[String(type.builtInRegistryHolder().key().location())] === true
  } catch (e) { msWarn('boss tag', e) }
  return false
}

// Player power (2026-12-16, user: "look at apoth gems and curios and enchants and apoth reforges ... i dont wanna nerf
// them just make enemies stronger"). Tier health assumes a tier T player hits for about the curve's 9 x 1.474^T at
// 1.6 swings a second without crits. Gems, reforges (Heirloom's +100 flat), curios, attack speed and Apothic multi-crits
// stack far past that. Power = the best of melee, a held bow and spells (msPowerRatioOf), against that baseline. When a player in range is r times above it, mobs spawning there
// get health x r^0.75 (capped x500) and damage x r^0.3 (capped x8): the strong build still kills much faster than the
// baseline, and a player without the gear meets the normal mobs. Buffed mobs give more XP and loot
// (lidgazcraft PowerRewards.java) so getting strong is never a loss.
// The damage factor is kept in the mob's persistent data (pt_power_dmg) so combat_rules.js scales its non-melee hits.
var MS_POWER_HP_ID = MS_RL.parse('packtweaks:power_health')
var MS_POWER_DMG_ID = MS_RL.parse('packtweaks:power_damage')
var MS_POWER_HP_EXP = 0.75, MS_POWER_HP_CAP = 500, MS_POWER_DMG_EXP = 0.3, MS_POWER_DMG_CAP = 8
var MS_BuiltIn = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
var MS_CRIT = null
var MS_Ranged = Java.loadClass('net.minecraft.world.item.ProjectileWeaponItem')
function msHolder(id) {
  try { return MS_BuiltIn.ATTRIBUTE.getHolder(MS_RL.parse(id)).orElse(null) } catch (e) { return null }
}
function msCritAttrs() {
  if (MS_CRIT == null) {
    MS_CRIT = { c: msHolder('apothic_attributes:crit_chance'), d: msHolder('apothic_attributes:crit_damage'),
      arrow: msHolder('apothic_attributes:arrow_damage'), draw: msHolder('apothic_attributes:draw_speed'),
      spell: msHolder('irons_spellbooks:spell_power'), schools: [] }
    // every school's power (Iron's and its addons): any attribute named *_spell_power
    try {
      MS_BuiltIn.ATTRIBUTE.keySet().forEach(function (k) {
        var s = String(k)
        if (/_spell_power$/.test(s)) { var h = msHolder(s); if (h != null) MS_CRIT.schools.push(h) }
      })
    } catch (e) { msWarn('spell schools', e) }
  }
  return MS_CRIT
}
function msAttr(player, holder, dflt) {
  if (holder == null) return dflt
  try { return Number(player.getAttributeValue(holder)) } catch (e) { return dflt }
}
// Apothic Attributes' crit (AttributeEvents.apothCriticalStrike, read 2026-12-16): while a roll is under the chance,
// the chance drops by 1 and the hit gains base x (crit damage - 1), and crit damage shrinks x0.85 for the next one.
// So extra crits add, they don't multiply. Expected multiplier:
function msCritMult(player) {
  var ca = msCritAttrs()
  var c = Math.max(0, msAttr(player, ca.c, 0.05)), d = msAttr(player, ca.d, 1.5)
  var mult = 1, p = 1
  for (var i = 0; i < 20 && c > 0 && d > 1; i++) {
    p *= Math.min(1, c)
    mult += p * (d - 1)
    c -= 1
    d *= 0.85
  }
  return mult
}
// Ratio of a player's output to what their tier assumes, best of melee, a held bow/crossbow, and spells.
// Melee: attack damage x attack speed (max 4) x crit, over the curve's 9 x 1.474^T x 1.6. Bows and spells are already
// raised to the mob's tier by DamageCurve, so only the player's own multipliers count: arrow damage x draw speed x
// crit for a held bow, spell power x the best school power for spells.
function msPowerRatioOf(player, tier) {
  var ca = msCritAttrs()
  var base = 9 * Math.pow(200 / 9, Math.min(8, Math.max(0, tier)) / 8) * 1.6
  var crit = msCritMult(player)
  var r = 1
  try {
    var ad = player.getAttributeValue(MS_Attributes.ATTACK_DAMAGE)
    var as = Math.min(4, Math.max(0.5, player.getAttributeValue(MS_Attributes.ATTACK_SPEED)))
    r = Math.max(r, ad * as * crit / base)
  } catch (e) { msWarn('melee power', e) }
  try {
    var held = player.getMainHandItem()
    if (held && held.getItem() instanceof MS_Ranged)
      r = Math.max(r, msAttr(player, ca.arrow, 1) * msAttr(player, ca.draw, 1) * crit)
  } catch (e) { msWarn('ranged power', e) }
  try {
    var school = 1
    ca.schools.forEach(function (h) { var v = msAttr(player, h, 1); if (v > school) school = v })
    r = Math.max(r, msAttr(player, ca.spell, 1) * school)
  } catch (e) { msWarn('spell power', e) }
  return r
}
// highest power ratio among players in range, against the tier the mob is scaled at
function msPowerRatio(entity, level, tier) {
  var best = 1
  try {
    level.getPlayers().forEach(function (p) {
      var dx = p.getX() - entity.getX(), dy = p.getY() - entity.getY(), dz = p.getZ() - entity.getZ()
      if (dx * dx + dy * dy + dz * dz > MS_RANGE * MS_RANGE) return
      try { if (p.isCreative() || p.isSpectator()) return } catch (x) {}
      var r = msPowerRatioOf(p, tier)
      if (r > best) best = r
    })
  } catch (e) { msWarn('power players', e) }
  return best
}

EntityEvents.spawned(function (event) {
  var entity = event.entity
  try {
    if (!entity || !entity.isLiving() || entity.isPlayer()) return
    if (!(entity instanceof MS_Enemy) && !msFightsLikeEnemy(entity)) return
  } catch (e) { msWarn('kind', e); return }
  var level = event.level
  var id = msEntityId(entity)
  try {
    if (MS_HP_FIX_ID == null) { MS_HP_FIX_ID = MS_RL.parse('packtweaks:boss_health_fix'); MS_ATK_FIX_ID = MS_RL.parse('packtweaks:boss_attack_fix') }
    var hf = MS_BOSS_HP_FIX[id], af = MS_BOSS_ATK_FIX[id]
    var hfA = hf ? entity.getAttribute(MS_Attributes.MAX_HEALTH) : null
    if (hfA != null && hfA.getModifier(MS_HP_FIX_ID) == null) {
      hfA.addPermanentModifier(new MS_Modifier(MS_HP_FIX_ID, hf - 1, MS_Op.ADD_MULTIPLIED_TOTAL))
      entity.setHealth(entity.getMaxHealth())
    }
    var afA = af ? entity.getAttribute(MS_Attributes.ATTACK_DAMAGE) : null
    if (afA != null && afA.getModifier(MS_ATK_FIX_ID) == null)
      afA.addPermanentModifier(new MS_Modifier(MS_ATK_FIX_ID, af - 1, MS_Op.ADD_MULTIPLIED_TOTAL))
  } catch (e) { msWarn('boss fix', e) }
  var tier = Math.max(msDimTier(level), msNearestPlayerTier(entity, level))
  tier = Math.max(tier, msOffMapTier(entity, level), msVeilTier(entity, level), MS_BOSS_MIN_TIER[id] || 0)
  if (tier < 2) return
  try {
    var attr = entity.getAttribute(MS_Attributes.MAX_HEALTH)
    if (attr == null || attr.getModifier(MS_ID) != null) return
    attr.addPermanentModifier(new MS_Modifier(MS_ID, MS_PER_TIER * (tier - 1), MS_Op.ADD_MULTIPLIED_BASE))
    var exp = MS_EXP_RATIO[Math.min(8, tier)]
    if (exp > 1 && attr.getModifier(MS_EXP_ID) == null)
      attr.addPermanentModifier(new MS_Modifier(MS_EXP_ID, exp - 1, MS_Op.ADD_MULTIPLIED_TOTAL))
    entity.setHealth(entity.getMaxHealth())
  } catch (e) { msWarn('apply', e) }
  try {
    // mobs without a melee attack (ghasts, creepers...) have no attack damage attribute and are left alone
    var dmg = entity.getAttribute(MS_Attributes.ATTACK_DAMAGE)
    if (dmg != null && dmg.getModifier(MS_DMG_ID) == null) {
      var dmgCurve = msIsBoss(entity) ? MS_BOSS_DMG_FACTOR : MS_DMG_FACTOR
      dmg.addPermanentModifier(new MS_Modifier(MS_DMG_ID, dmgCurve[Math.min(8, tier)] - 1, MS_Op.ADD_MULTIPLIED_BASE))
    }
  } catch (e) { msWarn('damage', e) }
  try {
    if (MS_TIER_ARMOR_ID == null) MS_TIER_ARMOR_ID = MS_RL.parse('packtweaks:tier_armor')
    var tar = entity.getAttribute(MS_Attributes.ARMOR)
    if (tar != null && tar.getModifier(MS_TIER_ARMOR_ID) == null && MS_TIER_ARMOR[Math.min(8, tier)] > 0)
      tar.addPermanentModifier(new MS_Modifier(MS_TIER_ARMOR_ID, MS_TIER_ARMOR[Math.min(8, tier)], MS_Op.ADD_VALUE))
  } catch (e) { msWarn('tier armour', e) }
  try { msGear(entity, level, tier) } catch (e) { msWarn('protection gear', e) }
  try {
    if (msIsBoss(entity)) {
      if (MS_ARMOR_ID == null) { MS_ARMOR_ID = MS_RL.parse('packtweaks:tier_boss_armor'); MS_TOUGH_ID = MS_RL.parse('packtweaks:tier_boss_toughness') }
      var steps = Math.min(8, tier) - 1
      var ar = entity.getAttribute(MS_Attributes.ARMOR)
      if (ar != null && ar.getModifier(MS_ARMOR_ID) == null) ar.addPermanentModifier(new MS_Modifier(MS_ARMOR_ID, MS_BOSS_ARMOR * steps, MS_Op.ADD_VALUE))
      var tg = entity.getAttribute(MS_Attributes.ARMOR_TOUGHNESS)
      if (tg != null && tg.getModifier(MS_TOUGH_ID) == null) tg.addPermanentModifier(new MS_Modifier(MS_TOUGH_ID, MS_BOSS_TOUGH * steps, MS_Op.ADD_VALUE))
    }
  } catch (e) { msWarn('boss armour', e) }
  try {
    // spawner mobs (tagged by lidgazcraft Spikes) skip power scaling: a strong player AFK at a farm isn't punished
    var r = entity.persistentData.getBoolean('pt_spawner') ? 1 : msPowerRatio(entity, level, tier)
    if (r > 1.05) {
      var hpF = Math.min(MS_POWER_HP_CAP, Math.pow(r, MS_POWER_HP_EXP))
      var dmF = Math.min(MS_POWER_DMG_CAP, Math.pow(r, MS_POWER_DMG_EXP))
      var hpA = entity.getAttribute(MS_Attributes.MAX_HEALTH)
      if (hpA != null && hpA.getModifier(MS_POWER_HP_ID) == null) {
        hpA.addPermanentModifier(new MS_Modifier(MS_POWER_HP_ID, hpF - 1, MS_Op.ADD_MULTIPLIED_TOTAL))
        entity.setHealth(entity.getMaxHealth())
        var adA = entity.getAttribute(MS_Attributes.ATTACK_DAMAGE)
        if (adA != null && adA.getModifier(MS_POWER_DMG_ID) == null)
          adA.addPermanentModifier(new MS_Modifier(MS_POWER_DMG_ID, dmF - 1, MS_Op.ADD_MULTIPLIED_TOTAL))
        entity.persistentData.putDouble('pt_power_dmg', dmF)
      }
    }
  } catch (e) { msWarn('power scaling', e) }
})
