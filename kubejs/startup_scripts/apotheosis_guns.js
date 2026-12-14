// Apotheosis on guns (2026-12-06): makes the bow-category damage stats count for bullets.
// v2 (2026-12-06): also makes enchantments on guns do something (see "Enchantments on guns" below).
//
// The guns join Apotheosis's bow category through data, with no script involved:
//   kubejs/data/packtweaks/tags/item/apotheosis_guns.json               the gun list
//   kubejs/data/apotheosis/data_maps/item/loot_category_overrides.json   #packtweaks:apotheosis_guns -> apotheosis:bow
// That gives guns rarities, affixes, reforging, sockets and gems. But Apothic Attributes applies
// arrow damage (the Elven affix, the Combatant gem) only to vanilla-style arrows, when they spawn,
// and none of the gun mods deals its real damage that way. This script applies the shooter's
// apothic_attributes:arrow_damage to the bullet hit itself:
//   HBM: bullets are plain entities, not projectiles. Damage of a hbm:bullet_* type, or dealt by an
//     hbm entity, that names a living attacker is multiplied. (Explosive rounds name the shooter
//     with no direct entity. The gluon gun sets health directly and is left out of the gun tag.)
//   Iron's Artifice (and epiaa): damage type irons_artifice:bullet with a living attacker. Its soul
//     damage is worked out from the already-multiplied bullet hit, so it is not multiplied again.
//   Warium: bullets are arrows, so Apothic Attributes already scales their small arrow hit. The real
//     hit (wariumce:armor_bypass_damage, or minecraft:arrow against bulletproof mobs) names no
//     attacker. When a Warium bullet lands (ProjectileImpactEvent) the script notes who shot that
//     target, and scales the attacker-less hit on the same target in the same tick. With
//     AG_WARIUM_CRITS it also rolls Apothic crits on that hit, the way Apothic does for other hits.
// HBM and Iron's Artifice hits already name the attacker, so Apothic crits, armour shred/pierce and
// protection shred/pierce work on them without help.
//
// Enchantments on guns. The anvil and the enchanting table accept them on guns because
// kubejs/data/minecraft/enchantment/{power,punch,flame,looting,unbreaking,mending}.json point their
// supported_items at the packtweaks:enchantable/* tags, which add the guns. (Apothic Enchanting already
// treats every unstackable item as enchantable, with enchantability 1, so the table needs nothing else.)
// None of the gun mods reads enchantments, so this script applies them. It uses the gun the shooter
// holds when the bullet lands: main hand first, then off hand, and only items in #packtweaks:apotheosis_guns.
//   Power:  gun damage x (1 + AG_POWER_PER_LEVEL x level), on the same hits as the arrow damage above.
//   Punch:  knockback away from the shooter, AG_PUNCH_PER_LEVEL x level, once per target per tick,
//           applied at the end of the tick so the hit's own knockback cannot halve it.
//   Flame:  sets the target on fire for AG_FLAME_SECONDS.
//   Unbreaking on HBM guns: every tick, any rise in the held gun's wear is cut to 1/(level+1),
//           the same average as vanilla Unbreaking on a tool.
//   Mending on HBM guns: XP from orbs that vanilla Mending did not spend repairs wear,
//           AG_MENDING_WEAR_PER_XP per point (vanilla repairs 2 durability per point).
// Modded enchantments on guns (2026-12-14, user: "allow more enchants on guns, modded ones"). Their
// kubejs/data/<mod>/enchantment/*.json copies point supported_items at packtweaks:enchantable/{sword,sharp_weapon}_and_guns
// (enchanting table offers unchanged; anvil and books accept guns). Their own code only looks at melee hits, so:
//   Venom (cyclic):        poison AG_VENOM_SECONDS, amplifier level - 1.
//   Frost Aspect (goetydelight): slowness II for AG_FROST_SECONDS x level, and the target freezes.
//   Life Leech (cyclic):   the shooter heals AG_LEECH_PER_LEVEL x level of the damage dealt, at most AG_LEECH_CAP a hit.
// Kill rewards that read the killer's main hand, like Looting: Scavenger and Knowledge of the Ages (Apothic
// Enchanting), Capturing (Apothic Spawners).
// These need no script: Looting on HBM and Iron's Artifice kills (the loot table reads the killer's
// main hand), and Unbreaking and Mending on the Warium Musket (the one gun with vanilla durability).

var AG_WARIUM_CRITS = true

var AG_ENCHANTS = true          // switch for everything in "Enchantments on guns"
var AG_POWER_PER_LEVEL = 0.08   // Power V = +40% gun damage; Apothic Enchanting lets Power reach IX (+72%)
var AG_PUNCH_PER_LEVEL = 0.5    // the strength a Knockback sword adds per level
var AG_FLAME_SECONDS = 5        // what a flame arrow does
var AG_VENOM_SECONDS = 4
var AG_FROST_SECONDS = 2
var AG_LEECH_PER_LEVEL = 0.05   // 5% of the hit per level
var AG_LEECH_CAP = 4            // health a single hit can give back
var AG_MobEffects = Java.loadClass('net.minecraft.world.effect.MobEffects')
var AG_EffectInstance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')
var AG_MENDING_WEAR_PER_XP = 2
var AG_DEBUG_HITS = 0         // logs the first N gun hits after a start (for bug hunts); 0 = off

var AG_EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')
var AG_LivingEntity = Java.loadClass('net.minecraft.world.entity.LivingEntity')
var AG_EntityHitResult = Java.loadClass('net.minecraft.world.phys.EntityHitResult')
var AG_ServerLevel = Java.loadClass('net.minecraft.server.level.ServerLevel')
var AG_Attr = null
var AG_NO_CRIT = null
try {
  AG_Attr = Java.loadClass('dev.shadowsoffire.apothic_attributes.api.ALObjects$Attributes')
  AG_NO_CRIT = Java.loadClass('dev.shadowsoffire.apothic_attributes.api.ALObjects$Tags').CANNOT_CRITICALLY_STRIKE
} catch (e) {
  console.error('[packtweaks] apotheosis guns: Apothic Attributes not found, script off: ' + e)
}
var AG_CritPayload = null
var AG_PacketDistributor = null
try {
  AG_CritPayload = Java.loadClass('dev.shadowsoffire.apothic_attributes.payload.CritParticlePayload')
  AG_PacketDistributor = Java.loadClass('net.neoforged.neoforge.network.PacketDistributor')
} catch (e) {}

// For the enchantments. (java.lang.System is blocked for scripts by kubejs.classfilter.txt, so stack
// identity is checked with ItemStack.equals, which ItemStack does not override.)
var AG_Player = Java.loadClass('net.minecraft.world.entity.player.Player')
var AG_EnchantmentHelper = Java.loadClass('net.minecraft.world.item.enchantment.EnchantmentHelper')
var AG_Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var AG_ResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
var AG_ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
var AG_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var AG_DataComponents = Java.loadClass('net.minecraft.core.component.DataComponents')
var AG_BuiltInRegistries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
var AG_debugLeft = 0
function agDebug(msg) { if (AG_debugLeft > 0) console.info('[packtweaks] gun debug: ' + msg) }
var AG_GUN_TAG = AG_TagKey.create(AG_Registries.ITEM, AG_ResourceLocation.parse('packtweaks:apotheosis_guns'))
var AG_HbmGun = null
try { AG_HbmGun = Java.loadClass('com.hbm.items.weapon.sedna.ItemGunBaseNT') } catch (e) {}

// Warium bullet entities whose hit calls General/GenericArmorBypassProcedure (CrustyChunksModEntities).
var AG_WARIUM_BULLETS = {
  'wariumce:smallbulletfire_projectile': true, 'wariumce:small_bullet_alt': true,
  'wariumce:small_bullet_hp': true, 'wariumce:small_bullet_stealth': true,
  'wariumce:bulletfire_projectile': true, 'wariumce:ap_medium_bullet': true,
  'wariumce:stealth_medium_bullet': true, 'wariumce:large_bullet_fire_projectile': true,
  'wariumce:large_ap_bullet': true, 'wariumce:large_stealth_bullet': true,
  'wariumce:extra_large_bullet_fire': true, 'wariumce:genericlarge_bullet': true,
  'wariumce:generic_large_bullet_green': true
}
// The attacker-less hits those procedures deal.
var AG_WARIUM_HIT_TYPES = { 'wariumce:armor_bypass_damage': true, 'minecraft:arrow': true }

var AG_pending = {}   // victim entity id -> shooter, for Warium bullets that landed this tick
var AG_pendingTick = -1
var AG_FAILED = false
var AG_ENCH_KEYS = {} // enchantment id -> ResourceKey
var AG_knock = {}     // victim entity id -> { victim, shooter, level }: Punch, applied at the end of the tick
var AG_orbXp = {}     // player entity id -> true while that player is picking up an XP orb this tick
var AG_wear = {}      // player entity id -> { main, off }: last seen HBM wear, for Unbreaking

// KubeJS renames some vanilla methods for scripts (Entity.getType -> id text, Entity.level -> getLevel,
// Level.getGameTime -> getTime, DamageSource.getEntity/getDirectEntity -> getActual/getImmediate),
// so each read tries the script name first.
function agEntityId(e) {
  var t = e.getType()
  try { return String(t.builtInRegistryHolder().key().location()) } catch (x) { return String(t) }
}
function agActual(source) {
  try { if (typeof source.getActual === 'function') return source.getActual() } catch (x) {}
  try { return source.getEntity() } catch (x) {}
  return null
}
function agImmediate(source) {
  try { if (typeof source.getImmediate === 'function') return source.getImmediate() } catch (x) {}
  try { return source.getDirectEntity() } catch (x) {}
  return null
}
function agTypeId(source) {
  try {
    var k = source.typeHolder().unwrapKey()
    if (k.isPresent()) return String(k.get().location())
  } catch (x) {}
  return ''
}
function agLevel(e) {
  try { if (typeof e.getLevel === 'function') return e.getLevel() } catch (x) {}
  try { return e.level() } catch (x) {}
  return null
}
function agNow(e) {
  var lvl = agLevel(e)
  if (!lvl) return null
  try { if (typeof lvl.getTime === 'function') return Number(lvl.getTime()) } catch (x) {}
  try { return Number(lvl.getGameTime()) } catch (x) {}
  return null
}
function agArrowDamage(shooter) {
  try { return Number(shooter.getAttributeValue(AG_Attr.ARROW_DAMAGE)) } catch (x) { return 1 }
}

// Enchantment level on a stack. Goes through EnchantmentHelper, so levels that Apotheosis affixes
// add (GetEnchantmentLevelEvent) count too.
function agEnchLevel(entity, id, stack) {
  if (!stack || stack.isEmpty()) return 0
  var lvl = agLevel(entity)
  if (!lvl) return 0
  try {
    var key = AG_ENCH_KEYS[id]
    if (!key) {
      key = AG_ResourceKey.create(AG_Registries.ENCHANTMENT, AG_ResourceLocation.parse(id))
      AG_ENCH_KEYS[id] = key
    }
    // getHolderOrThrow has a single signature, so Rhino cannot pick the wrong overload.
    var holder = lvl.registryAccess().registryOrThrow(AG_Registries.ENCHANTMENT).getHolderOrThrow(key)
    var n = Number(AG_EnchantmentHelper.getItemEnchantmentLevel(holder, stack))
    if (n > 0) return n
  } catch (x) { agDebug('enchant lookup failed for ' + id + ': ' + x) }
  // Fallback (2026-12-13): read the gun's own enchantments directly, matching by id text.
  try {
    var ench = stack.getTagEnchantments ? stack.getTagEnchantments() : stack.get(AG_DataComponents.ENCHANTMENTS)
    var it = ench.entrySet().iterator()
    while (it.hasNext()) {
      var e = it.next()
      var k = e.getKey().unwrapKey()
      if (k.isPresent() && String(k.get().location()) === id) return Number(e.getIntValue())
    }
  } catch (x2) { agDebug('enchant fallback failed for ' + id + ': ' + x2) }
  return 0
}
// Item ids in the gun tag. (2026-12-13: stack.is(AG_GUN_TAG) answered false for every gun under KubeJS, so no
// gun enchantment ever applied; getTagOrEmpty has one signature, so Rhino can't pick a wrong overload.)
// Rebuilt every 5 minutes, so a /reload that changes the tag is picked up.
var AG_GUN_IDS = null
var AG_GUN_IDS_AT = 0
function agGunIds() {
  var now = Date.now()
  if (AG_GUN_IDS && now - AG_GUN_IDS_AT < 300000) return AG_GUN_IDS
  var ids = {}, n = 0
  try {
    var it = AG_BuiltInRegistries.ITEM.getTagOrEmpty(AG_GUN_TAG).iterator()
    while (it.hasNext()) {
      var k = it.next().unwrapKey()
      if (k.isPresent()) { ids[String(k.get().location())] = true; n++ }
    }
  } catch (x) { agDebug('gun tag read failed: ' + x) }
  if (n > 0) { AG_GUN_IDS = ids; AG_GUN_IDS_AT = now }   // tags not loaded yet: try again next hit
  return ids
}
function agIsGun(stack) {
  if (!stack || stack.isEmpty()) return false
  return agGunIds()[String(AG_BuiltInRegistries.ITEM.getKey(stack.getItem()))] === true
}
// The gun the shooter holds: main hand first, then off hand.
function agHeldGun(shooter) {
  try {
    var main = shooter.getMainHandItem()
    if (agIsGun(main)) return main
    var off = shooter.getOffhandItem()
    if (agIsGun(off)) return off
  } catch (x) { agDebug('held gun check failed: ' + x) }
  return null
}
function agPowerMult(shooter) {
  if (!AG_ENCHANTS) return 1
  var gun = agHeldGun(shooter)
  if (!gun) return 1
  var p = agEnchLevel(shooter, 'minecraft:power', gun)
  return p > 0 ? 1 + AG_POWER_PER_LEVEL * p : 1
}

// Same roll as Apothic Attributes' own crit (AttributeEvents.apothCriticalStrike).
function agCrit(source, shooter, victim, amount) {
  try { if (AG_NO_CRIT && source.is(AG_NO_CRIT)) return amount } catch (x) {}
  var chance = Number(shooter.getAttributeValue(AG_Attr.CRIT_CHANCE))
  var critDmg = Number(shooter.getAttributeValue(AG_Attr.CRIT_DAMAGE))
  var rand = victim.getRandom()
  var dmg = amount
  while (rand.nextFloat() <= chance && critDmg > 1.0) {
    chance -= 1
    dmg += amount * (critDmg - 1.0)
    critDmg *= 0.85
  }
  if (dmg > amount && AG_CritPayload && AG_PacketDistributor) {
    try {
      AG_PacketDistributor.sendToPlayersTrackingChunk(agLevel(victim), victim.chunkPosition(), new AG_CritPayload(victim.getId()))
    } catch (x) {}
  }
  return dmg
}

function agOnImpact(event) {
  var proj = event.getProjectile()
  if (!AG_WARIUM_BULLETS[agEntityId(proj)]) return
  if (!(agLevel(proj) instanceof AG_ServerLevel)) return
  var hit = event.getRayTraceResult()
  if (!(hit instanceof AG_EntityHitResult)) return
  var victim = hit.getEntity()
  var shooter = proj.getOwner()
  if (!(victim instanceof AG_LivingEntity) || !(shooter instanceof AG_LivingEntity)) return
  var now = agNow(victim)
  if (now === null) return
  if (now !== AG_pendingTick) { AG_pending = {}; AG_pendingTick = now }
  AG_pending[victim.getId()] = shooter
}

// Who fired the bullet behind this damage, or null when it is not a gun hit.
function agGunHit(source, victim) {
  var type = agTypeId(source)
  var attacker = agActual(source)
  if (attacker instanceof AG_LivingEntity) {
    // HBM and Iron's Artifice
    var gun = type === 'irons_artifice:bullet' || type.indexOf('hbm:bullet') === 0
    if (!gun) {
      var direct = agImmediate(source)
      gun = direct != null && agEntityId(direct).indexOf('hbm:') === 0
    }
    return gun ? { shooter: attacker, warium: false } : null
  }
  // Warium's attacker-less bullet hit
  if (attacker != null || !AG_WARIUM_HIT_TYPES[type] || agImmediate(source) != null) return null
  if (agNow(victim) !== AG_pendingTick) return null
  var shooter = AG_pending[victim.getId()]
  return shooter ? { shooter: shooter, warium: true } : null
}

function agOnDamage(event) {
  var source = event.getSource()
  var victim = event.getEntity()
  var hit = agGunHit(source, victim)
  if (AG_DEBUG_HITS > 0 && hit && !hit.warium && AG_debugLeft === 0 && AG_DEBUG_HITS-- > 0) AG_debugLeft = 1
  if (!hit) {
    // debug: a player holding a gun did damage the script didn't count as a gun hit (another damage type?)
    if (AG_DEBUG_HITS > 0) {
      try {
        var who = agActual(source)
        if (who instanceof AG_Player && agHeldGun(who) && AG_DEBUG_HITS-- > 0) {
          AG_debugLeft = 1
          agDebug('NOT counted as a gun hit: by ' + who.getName().getString() + ' type=' + agTypeId(source) +
            ' direct=' + (agImmediate(source) ? agEntityId(agImmediate(source)) : 'none') + ' amount=' + event.getAmount())
          AG_debugLeft = 0
        }
      } catch (xn) {}
    }
    return
  }
  var mult = agArrowDamage(hit.shooter) * agPowerMult(hit.shooter)
  if (AG_debugLeft > 0) {
    try {
      var g = agHeldGun(hit.shooter)
      var raw = ''
      try { raw = g ? String(g.get(AG_DataComponents.ENCHANTMENTS)) : '' } catch (xr) { raw = 'unreadable: ' + xr }
      agDebug('hit by ' + hit.shooter.getName().getString() + ' type=' + agTypeId(source) + ' held=' + hit.shooter.getMainHandItem() +
        ' inGunTag=' + (g != null) + ' power=' + (g ? agEnchLevel(hit.shooter, 'minecraft:power', g) : -1) +
        ' ench=' + raw + ' arrowDmg=' + agArrowDamage(hit.shooter) + ' mult=' + mult + ' amount=' + event.getAmount())
    } catch (xd) { agDebug('debug line failed: ' + xd) }
    AG_debugLeft = 0
  }
  if (!hit.warium) {
    if (mult !== 1) event.setAmount(event.getAmount() * mult)
    return
  }
  var amount = event.getAmount() * mult
  if (AG_WARIUM_CRITS) amount = agCrit(source, hit.shooter, victim, amount)
  event.setAmount(amount)
}

// Flame and Punch, once the hit has really done damage.
function agOnDamagePost(event) {
  if (!(event.getNewDamage() > 0)) return
  var victim = event.getEntity()
  if (!(agLevel(victim) instanceof AG_ServerLevel)) return
  var hit = agGunHit(event.getSource(), victim)
  if (!hit) return
  var gun = agHeldGun(hit.shooter)
  if (!gun) return
  if (agEnchLevel(hit.shooter, 'minecraft:flame', gun) > 0) victim.igniteForSeconds(AG_FLAME_SECONDS)
  try {
    var venom = agEnchLevel(hit.shooter, 'cyclic:venom', gun)
    if (venom > 0) victim.addEffect(new AG_EffectInstance(AG_MobEffects.POISON, AG_VENOM_SECONDS * 20, venom - 1))
    var frost = agEnchLevel(hit.shooter, 'goetydelight:frost_aspect', gun)
    if (frost > 0) {
      victim.addEffect(new AG_EffectInstance(AG_MobEffects.MOVEMENT_SLOWDOWN, AG_FROST_SECONDS * 20 * frost, 1))
      victim.setTicksFrozen(Math.max(victim.getTicksFrozen(), victim.getTicksRequiredToFreeze() + 40 * frost))
    }
    var leech = agEnchLevel(hit.shooter, 'cyclic:life_leech', gun)
    if (leech > 0 && hit.shooter.isAlive())
      hit.shooter.heal(Math.min(AG_LEECH_CAP, event.getNewDamage() * AG_LEECH_PER_LEVEL * leech))
  } catch (x) { agFail(x) }
  var punch = agEnchLevel(hit.shooter, 'minecraft:punch', gun)
  if (punch > 0) {
    var old = AG_knock[victim.getId()]
    if (!old || old.level < punch) AG_knock[victim.getId()] = { victim: victim, shooter: hit.shooter, level: punch }
  }
}

function agOnServerTickEnd() {
  var any = false
  for (var id in AG_knock) {
    any = true
    var k = AG_knock[id]
    try {
      if (k.victim.isAlive()) {
        k.victim.knockback(AG_PUNCH_PER_LEVEL * k.level, k.shooter.getX() - k.victim.getX(), k.shooter.getZ() - k.victim.getZ())
        if (k.victim instanceof AG_Player) k.victim.hurtMarked = true // makes the server send the push to that player
      }
    } catch (x) { agFail(x) }
  }
  if (any) AG_knock = {}
  for (var p in AG_orbXp) { AG_orbXp = {}; break } // pickup flags only last for the tick they were set in
}

// How many configs (wear slots) an HBM gun has: 1, or 2 for akimbo guns.
function agHbmConfigs(stack) {
  try { return Number(stack.getItem().getConfigCount()) } catch (x) { return 2 } // an unused slot reads 0 wear
}
// Unbreaking on HBM guns. HBM keeps its own wear per gun config (ItemGunBaseNT.getWear/setWear) and
// raises it from several places when firing, so the script compares each tick with the last one.
function agHbmWearHand(player, stack, seen, hand) {
  if (stack.isEmpty() || !(stack.getItem() instanceof AG_HbmGun)) { delete seen[hand]; return }
  var unb = agEnchLevel(player, 'minecraft:unbreaking', stack)
  if (unb <= 0) { delete seen[hand]; return }
  var n = agHbmConfigs(stack)
  var wear = []
  for (var i = 0; i < n; i++) wear.push(Number(AG_HbmGun.getWear(stack, i)))
  var prev = seen[hand]
  if (prev && prev.stack.equals(stack) && prev.wear.length === n) { // same stack object as last tick
    for (var j = 0; j < n; j++) {
      var rise = wear[j] - prev.wear[j]
      if (rise > 0) {
        wear[j] = prev.wear[j] + rise / (unb + 1)
        AG_HbmGun.setWear(stack, j, wear[j])
      }
    }
  }
  seen[hand] = { stack: stack, wear: wear }
}
function agOnPlayerTick(event) {
  var player = event.getEntity()
  if (!(agLevel(player) instanceof AG_ServerLevel)) return
  var pid = player.getId()
  var seen = AG_wear[pid] || {}
  agHbmWearHand(player, player.getMainHandItem(), seen, 'main')
  agHbmWearHand(player, player.getOffhandItem(), seen, 'off')
  if (seen.main || seen.off) AG_wear[pid] = seen
  else delete AG_wear[pid]
}

// Mending on HBM guns. Orb pickup posts PickupXp, lets vanilla Mending spend what it can, then hands
// the rest to giveExperiencePoints, which posts XpChange, all in one call (Clumps keeps that order).
function agOnPickupXp(event) {
  AG_orbXp[event.getEntity().getId()] = true
}
function agOnXpChange(event) {
  var player = event.getEntity()
  var pid = player.getId()
  if (!AG_orbXp[pid]) return
  delete AG_orbXp[pid]
  var xp = event.getAmount()
  if (xp <= 0) return
  var hands = [player.getMainHandItem(), player.getOffhandItem()]
  for (var h = 0; h < hands.length && xp > 0; h++) {
    var stack = hands[h]
    if (stack.isEmpty() || !(stack.getItem() instanceof AG_HbmGun)) continue
    if (agEnchLevel(player, 'minecraft:mending', stack) <= 0) continue
    var n = agHbmConfigs(stack)
    for (var i = 0; i < n && xp > 0; i++) {
      var w = Number(AG_HbmGun.getWear(stack, i))
      if (!(w > 0)) continue
      var fix = Math.min(w, xp * AG_MENDING_WEAR_PER_XP)
      AG_HbmGun.setWear(stack, i, w - fix)
      xp -= Math.ceil(fix / AG_MENDING_WEAR_PER_XP)
    }
  }
  event.setAmount(Math.max(0, xp))
}

function agFail(e) { // never let a script error break the damage tick
  if (!AG_FAILED) { AG_FAILED = true; console.error('[packtweaks] apotheosis guns error (now silent): ' + e) }
}

if (AG_Attr) {
  try {
    // HIGH: after Apothic's projectile damage (HIGHEST), before HBM's damage threshold/resistance
    // (DamageResistanceHandler, run from Golem Core's listener at NORMAL), like any other damage bonus.
    NativeEvents.onEvent(AG_EventPriority.HIGH, 'net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
      try { agOnDamage(event) } catch (e) { agFail(e) }
    })
    // LOWEST: only impacts nothing else cancelled.
    NativeEvents.onEvent(AG_EventPriority.LOWEST, 'net.neoforged.neoforge.event.entity.ProjectileImpactEvent', function (event) {
      try { agOnImpact(event) } catch (e) { agFail(e) }
    })
  } catch (e) {
    console.error('[packtweaks] apotheosis guns not registered: ' + e)
  }
}

if (AG_ENCHANTS) {
  try {
    NativeEvents.onEvent(AG_EventPriority.NORMAL, 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Post', function (event) {
      try { agOnDamagePost(event) } catch (e) { agFail(e) }
    })
    NativeEvents.onEvent(AG_EventPriority.NORMAL, 'net.neoforged.neoforge.event.tick.ServerTickEvent$Post', function (event) {
      try { agOnServerTickEnd() } catch (e) { agFail(e) }
    })
    if (AG_HbmGun) {
      NativeEvents.onEvent(AG_EventPriority.NORMAL, 'net.neoforged.neoforge.event.tick.PlayerTickEvent$Post', function (event) {
        try { agOnPlayerTick(event) } catch (e) { agFail(e) }
      })
      // LOWEST on pickup: only orbs that nothing cancelled. LOW on the XP change: after other mods
      // have adjusted the amount.
      NativeEvents.onEvent(AG_EventPriority.LOWEST, 'net.neoforged.neoforge.event.entity.player.PlayerXpEvent$PickupXp', function (event) {
        try { agOnPickupXp(event) } catch (e) { agFail(e) }
      })
      NativeEvents.onEvent(AG_EventPriority.LOW, 'net.neoforged.neoforge.event.entity.player.PlayerXpEvent$XpChange', function (event) {
        try { agOnXpChange(event) } catch (e) { agFail(e) }
      })
    }
  } catch (e) {
    console.error('[packtweaks] apotheosis gun enchantments not registered: ' + e)
  }
}
