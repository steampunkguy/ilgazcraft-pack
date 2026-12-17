// Combat rules borrowed from Linggango's ideas (2026-12-05): no one-shots either way.
// 1. Players: at least DAMAGE_FLOOR of every hit gets through armor and resistances,
//    and a hit that would kill a player at full health leaves them on half a heart instead (2026-12-14, user; it was
//    "no hit takes more than half your max health", which also capped every PvP hit at ~10). Any other hit lands in full.
//    Mobs, hostile or not, can be one-hit (only bosses are limited, rule 2).
// 2. Bosses (entity tag packtweaks:bosses): lose at most 1/MIN_FIGHT_SECONDS of max health
//    per second, with BURST_SECONDS of saved-up budget. The limit is lifted for players
//    who have already beaten that boss (stage set in server_scripts/boss_extras.js).
// Uses NeoForge's LivingDamageEvent.Pre (damage after armor, just before it hits health).

var DAMAGE_FLOOR = 0.13
var ONE_HIT_LEFT = 1 // health a full-health player is left on after a would-be one-shot (half a heart)
// 2026-12-16 (user: "why can you only deal like max 3% of hp to the boss a hit?"): was 30 s / 3 s, so a boss took ~3% a
// second sustained. Now 5% a second with a 25% opening burst; the boss mods' own flat per-hit caps (Cataclysm, Goety,
// Legendary Monsters, 20-25 damage) were raised out of the way in their configs, so this is the only limit.
var MIN_FIGHT_SECONDS = 20
var BURST_SECONDS = 5

var DamageTypeTags = Java.loadClass('net.minecraft.tags.DamageTypeTags')
var TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
var BOSS_TAG = TagKey.create(Registries.ENTITY_TYPE, ResourceLocation.parse('packtweaks:bosses'))
// Boss tag members by id (2026-12-16): read from the registry instead of calling is(tag), whose overloads
// (TagKey/ResourceLocation/...) KubeJS's Rhino can resolve to the ResourceLocation one and throw on every call.
var CR_BOSS_IDS = null
function crBossIds() {
  if (CR_BOSS_IDS != null && CR_BOSS_IDS.n > 0) return CR_BOSS_IDS.ids
  var reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
  var ids = {}, n = 0;
  [BOSS_TAG].forEach(function (tag) {
    var it = reg.getTagOrEmpty(tag).iterator()
    while (it.hasNext()) { ids[String(it.next().unwrapKey().get().location())] = true; n++ }
  });
  CR_BOSS_IDS = { ids: ids, n: n }
  return ids
}
var Reduction = null
try { Reduction = Java.loadClass('net.neoforged.neoforge.common.damagesource.DamageContainer$Reduction') } catch (e) {}

var bossBudget = {} // entity UUID -> { tokens, tick }
// Endgame weapons that deal no damage below their tier (use locks, see server_scripts/tier_locks.js).
var LOCKED_WEAPONS = { 'malum:tyrving': 6, 'malum:weight_of_worlds': 6, 'malum:edge_of_deliverance': 6,
  // Mahoutsukai Noble Phantasms (their right-click abilities are locked in server_scripts/tier_locks.js)
  'mahoutsukai:caliburn': 5, 'mahoutsukai:clarent': 5, 'mahoutsukai:morgan': 5, 'mahoutsukai:rule_breaker': 5,
  'mahoutsukai:theripper': 5, 'mahoutsukai:rhongomyniad': 6,
  // Antarchy's Royal Guardian sword: 111 attack damage from one early boss's scales (2026-12-16, steampunk_guy: "very
  // strong and possible to get very early")
  'antarchy:royal_guardian_sword': 6 }
var lockWarned = {} // player UUID -> game time of last warning

// KubeJS replaces Entity.getType() with one that returns the id as text, so read the id either way.
var CR_ENTITY_REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
var CR_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
function crEntityId(e) {
  var t = e.getType()
  try { return String(t.builtInRegistryHolder().key().location()) } catch (x) { return String(t) }
}
function crEntityType(e) {
  return CR_ENTITY_REG.get(CR_RL.parse(crEntityId(e)))
}

function bossStage(entity) {
  return 'beat_' + crEntityId(entity).replace(/[^a-z0-9_]/g, '_')
}

// KubeJS hides some vanilla methods behind its own names (DamageSource.getEntity -> getActual),
// so every read here tries both.
function crSourceEntity(source) {
  try { if (typeof source.getActual === 'function') return source.getActual() } catch (x) {}
  try { return source.getEntity() } catch (x) {}
  try { return source.actual } catch (x) {}
  return null
}
function crItemId(stack) {
  try { return String(stack.getId()) } catch (x) {}
  try { return String(stack.getItem().builtInRegistryHolder().key().location()) } catch (x) {}
  return ''
}
function attackingPlayer(source) {
  var e = crSourceEntity(source)
  return e && e.isPlayer && e.isPlayer() ? e : null
}
// KubeJS (2101.7.2) hides Entity.level() from scripts and renames Level.getGameTime() to getTime()
// and Entity.getStringUUID() to getStringUuid() (checked in its mixins, 2026-12-06). Before this fix
// the boss limit and the locked-weapon warning below threw on the vanilla names and never worked.
function crNow(e) {
  try { return Number(e.getLevel().getTime()) } catch (x) {}
  return Number(e.level().getGameTime())
}
function crUuid(e) {
  try { return String(e.getStringUuid()) } catch (x) {}
  return String(e.getStringUUID())
}
var CR_FAILED = false

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
    try { crOnDamage(event) } catch (e) { // never let a script error crash the server tick
      if (!CR_FAILED) { CR_FAILED = true; console.error('[packtweaks] combat rules error (now silent): ' + e) }
    }
  })
} catch (e) {
  console.error('[packtweaks] combat rules not registered: ' + e)
}

// Tier damage for everything that isn't a melee swing (2026-12-12). server_scripts/mob_scaling.js scales a mob's
// attack damage attribute, which only reaches its melee hits. Arrows, spells, breath, explosions and boss abilities
// kept their base damage, so ranged mobs and bosses fell behind the gear. Here any hit on a player whose attacker
// carries the packtweaks:tier_health modifier (health +0.3 per tier above 1) gets the same damage factor the
// attribute gives (+0.2 per tier above 1), unless it is the mob's own melee hit with the attribute already raised.
// Runs before armor, so the 13% floor below scales with it.
var CR_Attributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
var CR_TIER_HP = ResourceLocation.parse('packtweaks:tier_health')
var CR_TIER_DMG = ResourceLocation.parse('packtweaks:tier_damage')
var CR_TIER_FAILED = false
// Damage audit (2026-12-16): copy of mob_scaling.js MS_DMG_FACTOR (T5 x3.2, T8 x10); the mob's tier is read back from
// its health modifier (0.3 per tier above 1)
var CR_DMG_FACTOR = [1, 1, 1.3, 1.7, 2.3, 3.2, 4.5, 6.5, 10]
// Boss balance audit (2026-12-17): bosses get the gentler boss curve, copy of mob_scaling.js MS_BOSS_DMG_FACTOR
var CR_BOSS_DMG_FACTOR = [1, 1, 1.25, 1.5, 1.8, 2.1, 2.5, 2.9, 3.4]
function crTierFactor(mob) {
  var hp = mob.getAttribute(CR_Attributes.MAX_HEALTH)
  var m = hp == null ? null : hp.getModifier(CR_TIER_HP)
  if (m == null) return 1
  var tier = Math.max(0, Math.min(8, Math.round(1 + Number(m.amount()) / 0.3)))
  // player-power factor set by mob_scaling.js (strong gem/reforge builds nearby when it spawned)
  var pw = 1
  try { pw = Number(mob.persistentData.getDouble('pt_power_dmg')) || 1 } catch (x) {}
  var curve = CR_DMG_FACTOR
  try { if (crBossIds()[crEntityId(mob)] === true) curve = CR_BOSS_DMG_FACTOR } catch (x) {}
  return curve[tier] * Math.max(1, pw)
}

// Boss hits on players far above their tier's defence (2026-12-17, user: "with apoth and enchants players can become
// ridiculously strong"). The boss curve above is tuned for a player on the defence curve (boss balance audit: armour +
// toughness 32 at T0 ... 58 at T8, 16-28 Protection points, 24-50 max health), and the power scaling in mob_scaling.js
// only measures offence, so a tank with double armour, capped Protection and double health took ~20 hits from a typical
// boss instead of ~10. A boss hit now grows with the square root of the player's surplus effective health against that
// hit (this player's max health / the share of the hit they take, over an on-curve player's at the boss's tier, the
// pack's armour and Protection formulas from config/apotheosis/apothic_attributes.cfg). A tank still lasts about
// sqrt(surplus) times as long as an on-curve player. On-curve and weaker players are unchanged. Bosses only.
var CR_DEF_AT = [32, 35, 38.5, 41.75, 45, 48.25, 51.5, 54.75, 58]
var CR_DEF_HP = [20, 20, 24, 28, 32, 36, 40, 44, 50]
var CR_DEF_EXP = 0.5, CR_DEF_CAP = 4
var CR_DEF_FAILED = false
function crMobTier(mob) {
  var hp = mob.getAttribute(CR_Attributes.MAX_HEALTH)
  var m = hp == null ? null : hp.getModifier(CR_TIER_HP)
  if (m == null) return 0
  return Math.max(0, Math.min(8, Math.round(1 + Number(m.amount()) / 0.3)))
}
// share of a hit an on-curve player takes: armour a / (a + armour + toughness), then Protection 1.5% a point (max 50%)
function crShare(hit, armour, prot) {
  var a = hit < 20 ? 10 : 10 + (hit - 20) / 2
  return Math.max(DAMAGE_FLOOR, a / (a + armour) * (1 - Math.min(0.015 * prot, 0.5)))
}
// the hit as it reached armour: after the tier scaling (incoming event), before armour, Protection and effects
// (NeoForge records each as the amount it took off; absorption and the damage event come after)
function crPreArmour(c, dmg) {
  if (Reduction == null) return dmg
  try { return dmg + c.getReduction(Reduction.ARMOR) + c.getReduction(Reduction.ENCHANTMENTS) + c.getReduction(Reduction.MOB_EFFECTS) } catch (e) {}
  return dmg
}
function crDefScale(player, source, hit, dmg) {
  if (!(hit > 0) || !(dmg > 0)) return 1
  var boss = crSourceEntity(source)
  if (!boss || !boss.isLiving || !boss.isLiving() || boss.isPlayer() || crBossIds()[crEntityId(boss)] !== true) return 1
  var t = crMobTier(boss)
  if (t < 2) return 1
  var mine = player.getMaxHealth() / Math.max(DAMAGE_FLOOR, dmg / hit)
  var onCurve = CR_DEF_HP[t] / crShare(hit, CR_DEF_AT[t], 16 + 2 * (t - 2))
  var d = mine / onCurve
  return d > 1 ? Math.min(CR_DEF_CAP, Math.pow(d, 1 - CR_DEF_EXP)) : 1
}

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
    try {
      var target = event.getEntity()
      if (!target || !target.isPlayer()) return
      var src = event.getSource()
      var mob = crSourceEntity(src) // KubeJS renames getEntity to getActual
      if (!mob || !mob.isLiving || !mob.isLiving() || mob.isPlayer()) return
      var direct = null
      try { direct = typeof src.getImmediate === 'function' ? src.getImmediate() : src.getDirectEntity() } catch (x) {}
      if (direct != null && direct.getId() == mob.getId()) { // Rhino wrappers: compare ids, not objects
        var ad = mob.getAttribute(CR_Attributes.ATTACK_DAMAGE)
        if (ad != null && ad.getModifier(CR_TIER_DMG) != null) return // melee: the attribute already did it
      }
      var f = crTierFactor(mob)
      if (f > 1) event.setAmount(event.getAmount() * f)
    } catch (e) {
      if (!CR_TIER_FAILED) { CR_TIER_FAILED = true; console.error('[packtweaks] tier damage error (now silent): ' + e) }
    }
  })
} catch (e) {
  console.error('[packtweaks] tier damage not registered: ' + e)
}

function crOnDamage(event) {
    var entity = event.getEntity()
    var source = event.getSource()
    if (source.is(DamageTypeTags.BYPASSES_INVULNERABILITY)) return // /kill, void
    var c = event.getContainer()
    var attacker = attackingPlayer(source)
    if (attacker && !attacker.isCreative()) {
      var wid = crItemId(attacker.getMainHandItem())
      var wt = LOCKED_WEAPONS[wid]
      if (wt && !attacker.stages.has('tier_' + wt)) {
        c.setNewDamage(0)
        var now0 = crNow(attacker), key = crUuid(attacker)
        if (!lockWarned[key] || now0 - lockWarned[key] > 100) {
          lockWarned[key] = now0
          attacker.tell('§c' + attacker.getMainHandItem().getHoverName().getString() + ' needs Tier ' + wt + '. Hold any Tier ' + wt + ' material once to unlock it (its tooltip says "Tier ' + wt + ' material").')
        }
        return
      }
    }
    var dmg = c.getNewDamage()
    var max = entity.getMaxHealth()

    if (entity.isPlayer()) {
      if (entity.isCreative() || entity.isSpectator()) return
      var hit = crPreArmour(c, dmg)
      // floor: part of the hit always lands (absorption hearts still count as protection). Taken from the hit as it
      // reached armour, so spells and projectiles raised by the tier factor above get a floor that scales with them
      // (until 2026-12-17 it read the original hit, which the incoming event's scaling doesn't change)
      var absorbed = 0
      if (Reduction) { try { absorbed = c.getReduction(Reduction.ABSORPTION) } catch (e) {} }
      var floor = Math.max(0, Math.max(c.getOriginalDamage(), hit) * DAMAGE_FLOOR - absorbed)
      if (dmg < floor) dmg = floor
      // bosses keep up with defence far above the tier curve (crDefScale), on the hit as it would land
      try { var ds = crDefScale(entity, source, hit, dmg); if (ds > 1) dmg = dmg * ds } catch (e) {
        if (!CR_DEF_FAILED) { CR_DEF_FAILED = true; console.error('[packtweaks] boss defence scaling error (now silent): ' + e) }
      }
      // one-shot guard: from full health, a lethal hit leaves half a heart (falls stay vanilla)
      var hp = entity.getHealth() // absorption is already taken off by this point (LivingDamageEvent.Pre)
      if (!source.is(DamageTypeTags.IS_FALL) && entity.getHealth() >= max - 0.01 && dmg >= hp)
        dmg = Math.max(0, hp - ONE_HIT_LEFT)
      if (dmg !== c.getNewDamage()) c.setNewDamage(dmg)
      return
    }

    if (crBossIds()[crEntityId(entity)] !== true) return
    var player = attacker
    if (player && player.stages.has(bossStage(entity))) return // already beaten: no limit
    var id = crUuid(entity)
    var now = crNow(entity)
    var perTick = max / (MIN_FIGHT_SECONDS * 20)
    var cap = perTick * 20 * BURST_SECONDS
    var b = bossBudget[id]
    if (!b) b = bossBudget[id] = { tokens: cap, tick: now }
    b.tokens = Math.min(cap, b.tokens + (now - b.tick) * perTick)
    b.tick = now
    if (dmg > b.tokens) { dmg = b.tokens; c.setNewDamage(dmg) }
    b.tokens -= dmg
    if (entity.getHealth() - dmg <= 0) delete bossBudget[id]
}
