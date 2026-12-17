// Tinkers tool levelling (2026-12-06). Every Tinkers tool, weapon, armor piece and shield earns XP from use and
// levels up. No modifier needed; ammo (arrows, shurikens) is left out. Tooltip: client_scripts/tinkers_leveling_tooltips.js.
//
//   XP from level L to L+1: 100 * (L+1)^2   (100, 400, 900 ... 14400; 1,400 to reach 3, 65,000 to reach 12)
//   No level cap (2026-12-17, user: "remove level cap for tinkers"): the tier caps (3/5/7/9/12) and the max level
//   of 12 are gone; the growing XP requirement is the only limit.
//
//   Mining (harvest tools; only blocks the tool is right for, nothing for instant-break blocks):
//     1 (hardness < 1.5) / 2 (stone, logs) / 3 (hardness 3+), +3 for ores (#c:ores)
//   Kills (the weapon in hand; for arrows and other projectiles the Tinkers bow/crossbow in either hand):
//     monsters: max HP / 2 (2 to 60) x place x world tier, at most 150; other mobs 1; players 0
//     place: overworld 1, nether 1.5, end 2, tier-locked dimensions 1 + 0.25 per tier above 1, any other 1.25
//     world tier (Apotheosis): Haven 1, Frontier 1.25, Ascent 1.5, Summit 1.75, Pinnacle 2
//     worn Tinkers armor and a held Tinkers shield each get a quarter of the kill
//   Bosses (#packtweaks:bosses): everyone who hit it in the last 5 minutes. Their weapon gets half of its own
//     current level requirement (at least 250), each worn armor piece and held shield a quarter (at least 125).
//   Armor: hits from mobs give each worn piece damage x 1.5 x place x world tier (1 to 30), at most once a second.
//   Shields: blocking a mob's hit gives the shield max(damage, 2) x 1.5 x place x world tier (1 to 30), at most once a second.
//
// Rewards: each level-up gives one pick, claimed with /tinkerlevel (the level-up chat message has buttons):
//   +1 upgrade slot (any item), +1 defense slot (armor and shields), or +1 Veteran (packtweaks:veteran:
//   Apothic Attributes stats for melee, harvest, bows, armor and shields). Levels 5 and 10 also add +1 ability slot.
// /tinkerlevel_test (ops): "xp <amount> [slot]", "boss [slot]", "reset [slot]" for testing.
//
// Data sits in the item's Tinkers persistent data: packtweaks:tl_level, packtweaks:tl_xp, packtweaks:tl_picks.
// XP is written at the end of the server tick, not inside the break/hurt/death events: Tinkers keeps its own
// copy of the tool while it swings or mines and writes that copy back afterwards, which would undo the XP.

var TKL_ToolStack = Java.loadClass('slimeknights.tconstruct.library.tools.nbt.ToolStack')
var TKL_ModifierId = Java.loadClass('slimeknights.tconstruct.library.modifiers.ModifierId')
var TKL_ModifierManager = Java.loadClass('slimeknights.tconstruct.library.modifiers.ModifierManager')
var TKL_SlotType = Java.loadClass('slimeknights.tconstruct.library.tools.SlotType')
var TKL_IModifiable = Java.loadClass('slimeknights.tconstruct.library.tools.item.IModifiable')
var TKL_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var TKL_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var TKL_Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var TKL_Slot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
var TKL_SoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents')
var TKL_SoundSource = Java.loadClass('net.minecraft.sounds.SoundSource')
var TKL_WorldTier = null
try {
  TKL_WorldTier = Java.loadClass('dev.shadowsoffire.apotheosis.tiers.WorldTier')
} catch (e) {
  console.error('[packtweaks] Tinkers levelling: Apotheosis WorldTier not found, world tier bonus off: ' + e)
}

var TKL_KEY_LEVEL = TKL_RL.parse('packtweaks:tl_level')
var TKL_KEY_XP = TKL_RL.parse('packtweaks:tl_xp')
var TKL_KEY_PICKS = TKL_RL.parse('packtweaks:tl_picks')
var TKL_VETERAN = new TKL_ModifierId('packtweaks', 'veteran')
var TKL_MAX_LEVEL = 1000000
var TKL_ABILITY_LEVELS = { 5: true, 10: true }
var TKL_BOSS_WINDOW_MS = 5 * 60 * 1000
var TKL_ARMOR_HIT_MS = 1000

function tklItemTag(id) {
  return TKL_TagKey.create(TKL_Registries.ITEM, TKL_RL.parse(id))
}
var TKL_TAG = {
  modifiable: tklItemTag('tconstruct:modifiable'),
  ammo: tklItemTag('tconstruct:modifiable/ammo'),
  harvest: tklItemTag('tconstruct:modifiable/harvest'),
  ranged: tklItemTag('tconstruct:modifiable/ranged'),
  worn: tklItemTag('tconstruct:modifiable/armor/worn'),
  shields: tklItemTag('tconstruct:modifiable/shields'),
  meleePrimary: tklItemTag('tconstruct:modifiable/melee/primary'),
  harvestPrimary: tklItemTag('tconstruct:modifiable/harvest/primary'),
  bows: tklItemTag('tconstruct:modifiable/ranged/bows')
}
var TKL_ORES = TKL_TagKey.create(TKL_Registries.BLOCK, TKL_RL.parse('c:ores'))
var TKL_BOSSES = TKL_TagKey.create(TKL_Registries.ENTITY_TYPE, TKL_RL.parse('packtweaks:bosses'))
// Boss tag members by id (2026-12-16): read from the registry instead of calling is(tag), whose overloads
// (TagKey/ResourceLocation/...) KubeJS's Rhino can resolve to the ResourceLocation one and throw on every call.
var TKL_BOSS_IDS = null
function tklBossIds() {
  if (TKL_BOSS_IDS != null && TKL_BOSS_IDS.n > 0) return TKL_BOSS_IDS.ids
  var reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
  var ids = {}, n = 0;
  [TKL_BOSSES].forEach(function (tag) {
    var it = reg.getTagOrEmpty(tag).iterator()
    while (it.hasNext()) { ids[String(it.next().unwrapKey().get().location())] = true; n++ }
  });
  TKL_BOSS_IDS = { ids: ids, n: n }
  return ids
}

var TKL_SLOTS = {
  mainhand: TKL_Slot.MAINHAND, offhand: TKL_Slot.OFFHAND,
  head: TKL_Slot.HEAD, chest: TKL_Slot.CHEST, legs: TKL_Slot.LEGS, feet: TKL_Slot.FEET
}
var TKL_SLOT_NAMES = ['mainhand', 'offhand', 'head', 'chest', 'legs', 'feet']
var TKL_ARMOR_SLOTS = ['head', 'chest', 'legs', 'feet']

// Copy of DIM_TIERS / DIM_NAMESPACE_TIERS in startup_scripts/tier_locks_native.js (2026-12-06):
// startup and server scripts don't share variables.
var TKL_PLACE = { 'minecraft:overworld': 1, 'minecraft:the_nether': 1.5, 'minecraft:the_end': 2 }
var TKL_DIM_TIERS = {
  'twilightforest:twilight_forest': 2, 'undergarden:undergarden': 3, 'deeperdarker:otherside': 3,
  'eternal_starlight:starlight': 6, 'nuclearcraft:wasteland': 5, 'thaumaturge_tinkerer:bedrock': 5,
  'mahoutsukai:reality_marble': 6, 'thaumaturge:outer_lands': 6, 'macabre:the_pit': 4, 'macabre:limbo': 4,
  // NTM Space planets (space on NTM only, 2026-12-07)
  'ntmspace:orbit': 5, 'ntmspace:mun': 5, 'ntmspace:minmus': 5, 'ntmspace:duna': 6, 'ntmspace:ike': 6, 'ntmspace:moho': 6,
  'ntmspace:eve': 7, 'ntmspace:dres': 7, 'ntmspace:laythe': 7, 'ntmspace:tekto': 7, 'ntmspace:thatmo': 7,
  'packtweaks:the_veil': 2   // the magic dimension (2026-12-12)
}
var TKL_NS_TIERS = { 'ntmspace': 7, 'infinity': 7, 'antarchy': 2 }

var TKL_OPTIONS = {
  upgrade: { label: '+1 Upgrade slot', hover: 'A free Tinkers upgrade slot.' },
  defense: { label: '+1 Defense slot', hover: 'A free Tinkers defense slot (protection modifiers).' },
  veteran: { label: '+1 Veteran', hover: 'Veteran modifier, per level: melee +1.5% crit chance and +4% crit damage, ' +
    'harvest tools +4% mining speed, bows and crossbows +3% projectile damage, armor and shields +0.4% dodge.' }
}

var TKL_WARNED = {}
function tklWarn(key, e) {
  if (TKL_WARNED[key]) return
  TKL_WARNED[key] = true
  console.error('[packtweaks] Tinkers levelling hook "' + key + '" failed and will keep being skipped silently: ' + e)
}

// Some mods' player-like entities (EvilCraft Vengeance Spirit) say isPlayer() but have no isFake(): count them as fake
function tklFake(e) {
  try { return typeof e.isFake !== 'function' || e.isFake() } catch (x) { return true }
}

function tklIs(stack, tag) {
  return !stack.isEmpty() && stack['is(net.minecraft.tags.TagKey)'](tag)
}

function tklEligible(stack) {
  if (!stack || stack.isEmpty()) return false
  try {
    if (!(stack.getItem() instanceof TKL_IModifiable)) return false
  } catch (e) { tklWarn('instanceof', e) }
  return tklIs(stack, TKL_TAG.modifiable) && !tklIs(stack, TKL_TAG.ammo)
}

function tklNeed(level) {
  return 100 * (level + 1) * (level + 1)
}

function tklCap(player) {
  return TKL_MAX_LEVEL
  try {
    var stages = player.stages
    if (stages.has('tier_7')) return 12
    if (stages.has('tier_5')) return 9
    if (stages.has('tier_4')) return 7
    if (stages.has('tier_2')) return 5
  } catch (e) { tklWarn('cap', e) }
  return 3
}

function tklNextCapText(cap) {
  return ''
  if (cap < 5) return 'Tier 2 raises it to 5.'
  if (cap < 7) return 'Tier 4 raises it to 7.'
  if (cap < 9) return 'Tier 5 raises it to 9.'
  if (cap < 12) return 'Tier 7 raises it to 12.'
  return ''
}

function tklPlace(entity) {
  try {
    var id = String(entity.getLevel().getDimension())
    if (TKL_PLACE[id]) return TKL_PLACE[id]
    var t = TKL_DIM_TIERS[id] || TKL_NS_TIERS[id.split(':')[0]] || 0
    return t ? 1 + 0.25 * (t - 1) : 1.25
  } catch (e) { tklWarn('place', e) }
  return 1
}

function tklWorldTier(player) {
  if (!TKL_WorldTier) return 1
  try {
    return 1 + 0.25 * TKL_WorldTier.getTier(player).ordinal()
  } catch (e) { tklWarn('worldtier', e) }
  return 1
}

function tklIsBoss(entity) {
  try {
    return tklBossIds()[String(entity.getEntityType().builtInRegistryHolder().key().location())] === true
  } catch (e) { tklWarn('bosstag', e) }
  return false
}

// ---- award queue (applied at the end of the server tick) ----
var TKL_QUEUE = []
function tklQueue(player, stack, slot, xp, boss) {
  if (!(xp > 0) && !(boss > 0)) return
  var last = TKL_QUEUE.length ? TKL_QUEUE[TKL_QUEUE.length - 1] : null
  if (last && !boss && !last.boss && last.stack === stack) {
    last.xp += xp
    return
  }
  TKL_QUEUE.push({ player: player, stack: stack, slot: slot, xp: xp > 0 ? xp : 0, boss: boss > 0 ? boss : 0 })
}

function tklApply(entry) {
  var stack = entry.stack
  if (!tklEligible(stack)) return
  var tool = TKL_ToolStack.from(stack)
  var data = tool.getPersistentData()
  var level = data.getInt(TKL_KEY_LEVEL)
  if (level >= TKL_MAX_LEVEL) return
  var gain = entry.xp
  if (entry.boss > 0) gain += Math.max(Math.round(500 * entry.boss), Math.round(tklNeed(level) * entry.boss))
  gain = Math.floor(gain)
  if (gain <= 0) return
  var cap = tklCap(entry.player)
  var oldXp = data.getInt(TKL_KEY_XP)
  var xp = oldXp + gain
  var ups = 0
  var abilityBonus = 0
  while (level < cap && level < TKL_MAX_LEVEL && xp >= tklNeed(level)) {
    xp -= tklNeed(level)
    level++
    ups++
    if (TKL_ABILITY_LEVELS[level]) abilityBonus++
  }
  if (level >= TKL_MAX_LEVEL) xp = 0
  else if (level >= cap) xp = Math.min(xp, tklNeed(level))
  if (ups > 0) {
    if (abilityBonus > 0) data.addSlots(TKL_SlotType.ABILITY, abilityBonus)
    data.putInt(TKL_KEY_LEVEL, level)
    data.putInt(TKL_KEY_PICKS, data.getInt(TKL_KEY_PICKS) + ups)
  }
  xp = Math.floor(xp)
  // a capped tool with a full bar keeps the same value: skip the write (and the item resync)
  if (ups > 0 || xp !== oldXp || !data.contains(TKL_KEY_XP)) data.putInt(TKL_KEY_XP, xp)
  if (ups > 0) tklAnnounce(entry.player, stack, entry.slot, level, abilityBonus, cap)
}

function tklAnnounce(player, stack, slot, level, abilityBonus, cap) {
  try {
    player.tell(Text.gold('[Tinkers] ').append(stack.getHoverName()).append(Text.yellow(' reached level ' + level + '!')))
    if (abilityBonus > 0) player.tell(Text.aqua('Milestone: +' + abilityBonus + ' ability slot.'))
    var picks = TKL_ToolStack.from(stack).getPersistentData().getInt(TKL_KEY_PICKS)
    player.tell(tklPickLine(stack, slot, picks))
    if (level >= cap && level < TKL_MAX_LEVEL) {
      player.tell(Text.gray('Level ' + cap + ' is the cap for your tier. ' + tklNextCapText(cap)))
    }
  } catch (e) { tklWarn('announce', e) }
  try {
    player.playNotifySound(TKL_SoundEvents.PLAYER_LEVELUP, TKL_SoundSource.PLAYERS, 0.6, 1.2)
  } catch (e) { tklWarn('sound', e) }
}

function tklOptions(stack) {
  var opts = ['upgrade']
  var armorLike = tklIs(stack, TKL_TAG.worn) || tklIs(stack, TKL_TAG.shields)
  if (armorLike) opts.push('defense')
  var veteranFits = armorLike || tklIs(stack, TKL_TAG.meleePrimary) || tklIs(stack, TKL_TAG.harvestPrimary) ||
    tklIs(stack, TKL_TAG.bows)
  if (veteranFits) {
    try {
      if (TKL_ModifierManager.INSTANCE.contains(TKL_VETERAN)) opts.push('veteran')
    } catch (e) { tklWarn('veteran', e) }
  }
  return opts
}

function tklPickLine(stack, slot, picks) {
  var line = Text.yellow('Choose a reward' + (picks > 1 ? ' (' + picks + ' waiting)' : '') + ': ')
  var opts = tklOptions(stack)
  for (var i = 0; i < opts.length; i++) {
    var o = TKL_OPTIONS[opts[i]]
    if (i > 0) line.append(Text.gray(' '))
    line.append(Text.green('[' + o.label + ']').clickRunCommand('/tinkerlevel ' + opts[i] + ' ' + slot).hover(Text.gray(o.hover)))
  }
  return line
}

// ---- XP sources ----
function tklWeapon(player, source) {
  var direct = null
  try { direct = source.getImmediate() } catch (e) {}
  var ranged = direct != null && !direct.isLiving()
  var names = ranged ? ['mainhand', 'offhand'] : ['mainhand']
  for (var i = 0; i < names.length; i++) {
    var stack = player.getItemBySlot(TKL_SLOTS[names[i]])
    if (!tklEligible(stack)) continue
    if (ranged && !tklIs(stack, TKL_TAG.ranged)) continue
    return { stack: stack, slot: names[i] }
  }
  return null
}

// worn armor, plus one held shield that isn't the weapon
function tklShare(player, xp, boss, weaponSlot) {
  for (var i = 0; i < TKL_ARMOR_SLOTS.length; i++) {
    var armor = player.getItemBySlot(TKL_SLOTS[TKL_ARMOR_SLOTS[i]])
    if (tklEligible(armor) && tklIs(armor, TKL_TAG.worn)) tklQueue(player, armor, TKL_ARMOR_SLOTS[i], xp, boss)
  }
  var hands = ['offhand', 'mainhand']
  for (var j = 0; j < hands.length; j++) {
    if (hands[j] === weaponSlot) continue
    var held = player.getItemBySlot(TKL_SLOTS[hands[j]])
    if (tklEligible(held) && tklIs(held, TKL_TAG.shields)) {
      tklQueue(player, held, hands[j], xp, boss)
      return
    }
  }
}

function tklKillXp(victim, killer) {
  if (!victim.isMonster()) return 1
  var base = Math.max(2, Math.min(60, victim.getMaxHealth() / 2))
  return Math.min(150, Math.round(base * tklPlace(victim) * tklWorldTier(killer)))
}

BlockEvents.broken(function (event) {
  try {
    var player = event.player
    if (!player || tklFake(player)) return
    var stack = player.getItemBySlot(TKL_Slot.MAINHAND)
    if (!tklEligible(stack) || !tklIs(stack, TKL_TAG.harvest)) return
    var block = event.block
    var state = block.getBlockState()
    var hardness = state.getDestroySpeed(block.getLevel(), block.getPos())
    if (!(hardness > 0)) return
    if (!stack.isCorrectToolForDrops(state)) return
    var xp = hardness < 1.5 ? 1 : (hardness < 3 ? 2 : 3)
    if (state['is(net.minecraft.tags.TagKey)'](TKL_ORES)) xp += 3
    tklQueue(player, stack, 'mainhand', xp, 0)
  } catch (e) { tklWarn('mining', e) }
})

var TKL_BOSS_HITS = {}
var TKL_LAST_ARMOR_HIT = {}
var TKL_LAST_SHIELD_HIT = {}

function tklBossHit(boss, source) {
  var attacker = source.getActual()
  if (!attacker || !attacker.isPlayer() || tklFake(attacker)) return
  var id = String(boss.getStringUuid())
  var rec = TKL_BOSS_HITS[id]
  if (!rec) {
    rec = { t: 0, players: {} }
    TKL_BOSS_HITS[id] = rec
  }
  var now = Date.now()
  rec.t = now
  var pid = String(attacker.getStringUuid())
  var old = rec.players[pid]
  var weapon = tklWeapon(attacker, source)
  rec.players[pid] = { player: attacker, weapon: weapon || (old ? old.weapon : null), t: now }
}

function tklBossDeath(boss, source) {
  var id = String(boss.getStringUuid())
  var rec = TKL_BOSS_HITS[id]
  delete TKL_BOSS_HITS[id]
  var now = Date.now()
  var list = []
  var seen = {}
  if (rec) {
    for (var pid in rec.players) {
      var p = rec.players[pid]
      if (now - p.t > TKL_BOSS_WINDOW_MS) continue
      seen[pid] = true
      list.push(p)
    }
  }
  var killer = null
  try { killer = source.getActual() } catch (e) {}
  if (killer && killer.isPlayer() && !tklFake(killer)) {
    var kid = String(killer.getStringUuid())
    if (!seen[kid]) list.push({ player: killer, weapon: tklWeapon(killer, source), t: now })
  }
  for (var i = 0; i < list.length; i++) {
    var q = list[i]
    if (q.player.isRemoved()) continue
    if (q.weapon) tklQueue(q.player, q.weapon.stack, q.weapon.slot, 0, 0.5)
    tklShare(q.player, 0, 0.25, q.weapon ? q.weapon.slot : null)
  }
}

function tklPlayerHurt(player, source, damage) {
  if (tklFake(player)) return
  var attacker = source.getActual()
  if (!attacker || !attacker.isLiving() || attacker.isPlayer()) return
  var mult = tklPlace(player) * tklWorldTier(player)
  if (damage > 0) {
    var pid = String(player.getStringUuid())
    var now = Date.now()
    if (!TKL_LAST_ARMOR_HIT[pid] || now - TKL_LAST_ARMOR_HIT[pid] >= TKL_ARMOR_HIT_MS) {
      TKL_LAST_ARMOR_HIT[pid] = now
      var xp = Math.min(30, Math.max(1, Math.round(damage * 1.5 * mult)))
      for (var i = 0; i < TKL_ARMOR_SLOTS.length; i++) {
        var armor = player.getItemBySlot(TKL_SLOTS[TKL_ARMOR_SLOTS[i]])
        if (tklEligible(armor) && tklIs(armor, TKL_TAG.worn)) tklQueue(player, armor, TKL_ARMOR_SLOTS[i], xp, 0)
      }
    }
  }
  if (player.isBlocking()) {
    var shield = player.getUseItem()
    if (tklEligible(shield) && tklIs(shield, TKL_TAG.shields)) {
      var sid = String(player.getStringUuid())
      var sNow = Date.now()
      if (!TKL_LAST_SHIELD_HIT[sid] || sNow - TKL_LAST_SHIELD_HIT[sid] >= TKL_ARMOR_HIT_MS) {
        TKL_LAST_SHIELD_HIT[sid] = sNow
        var hand = String(player.getUsedItemHand()) === 'OFF_HAND' ? 'offhand' : 'mainhand'
        tklQueue(player, shield, hand, Math.min(30, Math.max(1, Math.round(Math.max(damage, 2) * 1.5 * mult))), 0)
      }
    }
  }
}

EntityEvents.afterHurt(function (event) {
  try {
    var victim = event.entity
    if (victim.isPlayer()) {
      tklPlayerHurt(victim, event.source, event.damage)
      return
    }
    if (tklIsBoss(victim)) tklBossHit(victim, event.source)
  } catch (e) { tklWarn('hurt', e) }
})

EntityEvents.death(function (event) {
  try {
    var victim = event.entity
    if (victim.isPlayer()) return
    var source = event.source
    if (tklIsBoss(victim)) {
      tklBossDeath(victim, source)
      return
    }
    var killer = source.getActual()
    if (!killer || !killer.isPlayer() || tklFake(killer)) return
    var xp = tklKillXp(victim, killer)
    if (xp <= 0) return
    var weapon = tklWeapon(killer, source)
    if (weapon) tklQueue(killer, weapon.stack, weapon.slot, xp, 0)
    var share = Math.floor(xp / 4)
    if (share > 0) tklShare(killer, share, 0, weapon ? weapon.slot : null)
  } catch (e) { tklWarn('death', e) }
})

var TKL_TICKS = 0
ServerEvents.tick(function (event) {
  if (TKL_QUEUE.length) {
    var q = TKL_QUEUE
    TKL_QUEUE = []
    for (var i = 0; i < q.length; i++) {
      try { tklApply(q[i]) } catch (e) { tklWarn('apply', e) }
    }
  }
  TKL_TICKS++
  if (TKL_TICKS % 6000 === 0) {
    var now = Date.now()
    for (var id in TKL_BOSS_HITS) {
      if (now - TKL_BOSS_HITS[id].t > 2 * TKL_BOSS_WINDOW_MS) delete TKL_BOSS_HITS[id]
    }
    for (var pid in TKL_LAST_ARMOR_HIT) {
      if (now - TKL_LAST_ARMOR_HIT[pid] > 60000) delete TKL_LAST_ARMOR_HIT[pid]
    }
    for (var sid in TKL_LAST_SHIELD_HIT) {
      if (now - TKL_LAST_SHIELD_HIT[sid] > 60000) delete TKL_LAST_SHIELD_HIT[sid]
    }
  }
})

// ---- /tinkerlevel ----
function tklInfo(event, player) {
  var any = false
  for (var i = 0; i < TKL_SLOT_NAMES.length; i++) {
    var name = TKL_SLOT_NAMES[i]
    var stack = player.getItemBySlot(TKL_SLOTS[name])
    if (!tklEligible(stack)) continue
    any = true
    var data = TKL_ToolStack.from(stack).getPersistentData()
    var level = data.getInt(TKL_KEY_LEVEL)
    var picks = data.getInt(TKL_KEY_PICKS)
    var progress = level >= TKL_MAX_LEVEL ? ' (max)' : ', ' + data.getInt(TKL_KEY_XP) + ' / ' + tklNeed(level) + ' XP'
    event.respond(Text.gold(name + ': ').append(stack.getHoverName()).append(Text.gray(' level ' + level + progress)))
    if (picks > 0) event.respond(tklPickLine(stack, name, picks))
  }
  if (!any) event.respond(Text.gray('Hold or wear a Tinkers tool, weapon, armor piece or shield.'))
  var cap = tklCap(player)
  event.respond(Text.gray('Level cap for your tier: ' + cap + '. ' + tklNextCapText(cap)))
}

function tklPick(event, player, choice, slotName) {
  var slot = TKL_SLOTS[slotName]
  if (!slot) {
    event.respond(Text.red('Unknown slot "' + slotName + '": use mainhand, offhand, head, chest, legs or feet.'))
    return
  }
  var stack = player.getItemBySlot(slot)
  if (!tklEligible(stack)) {
    event.respond(Text.red('No Tinkers item in your ' + slotName + '.'))
    return
  }
  var opts = tklOptions(stack)
  if (opts.indexOf(choice) < 0) {
    event.respond(Text.red('Rewards for this item: ' + opts.join(', ') + '.'))
    return
  }
  var tool = TKL_ToolStack.from(stack)
  var data = tool.getPersistentData()
  var picks = data.getInt(TKL_KEY_PICKS)
  if (picks <= 0) {
    event.respond(Text.yellow('That item has no level-up reward waiting.'))
    return
  }
  if (choice === 'upgrade') data.addSlots(TKL_SlotType.UPGRADE, 1)
  else if (choice === 'defense') data.addSlots(TKL_SlotType.DEFENSE, 1)
  else tool.addModifier(TKL_VETERAN, 1)
  data.putInt(TKL_KEY_PICKS, picks - 1)
  event.respond(Text.green(TKL_OPTIONS[choice].label + ' added to ').append(stack.getHoverName()).append(Text.green('.')))
  if (picks - 1 > 0) event.respond(tklPickLine(stack, slotName, picks - 1))
}

ServerEvents.basicPublicCommand('tinkerlevel', function (event) {
  try {
    var player = event.getPlayer()
    if (!player) {
      event.respond(Text.red('Only players can use this.'))
      return
    }
    var args = String(event.input || '').trim().toLowerCase().split(/\s+/)
    if (!args[0] || args[0] === 'info') tklInfo(event, player)
    else tklPick(event, player, args[0], args[1] || 'mainhand')
  } catch (e) {
    tklWarn('command', e)
    event.respond(Text.red('Tinkers levelling failed, see the server log.'))
  }
})

ServerEvents.basicCommand('tinkerlevel_test', function (event) {
  try {
    var player = event.getPlayer()
    if (!player) return
    var args = String(event.input || '').trim().toLowerCase().split(/\s+/)
    var what = args[0]
    var slotName = (what === 'xp' ? args[2] : args[1]) || 'mainhand'
    var slot = TKL_SLOTS[slotName]
    var stack = slot ? player.getItemBySlot(slot) : null
    if (!stack || !tklEligible(stack)) {
      event.respond(Text.red('Usage: /tinkerlevel_test xp <amount> [slot] | boss [slot] | reset [slot], with a Tinkers item in that slot.'))
      return
    }
    if (what === 'xp') tklApply({ player: player, stack: stack, slot: slotName, xp: parseInt(args[1], 10) || 0, boss: 0 })
    else if (what === 'boss') tklApply({ player: player, stack: stack, slot: slotName, xp: 0, boss: 0.5 })
    else if (what === 'reset') {
      var data = TKL_ToolStack.from(stack).getPersistentData()
      data.remove(TKL_KEY_LEVEL)
      data.remove(TKL_KEY_XP)
      data.remove(TKL_KEY_PICKS)
      event.respond(Text.gray('Level data cleared (slots and Veteran already granted stay).'))
      return
    } else {
      event.respond(Text.red('Usage: /tinkerlevel_test xp <amount> [slot] | boss [slot] | reset [slot]'))
      return
    }
    tklInfo(event, player)
  } catch (e) {
    tklWarn('testcommand', e)
    event.respond(Text.red('Failed: ' + e))
  }
})

// Level candies (2026-12-17, user: "add like lvl candy for you tool"; items in lidgazcraft): use a candy from the main
// hand on the Tinkers item in the off hand. Tool Candy +1,000 XP, Rare Tool Candy exactly one level.
var TKL_CANDY = { 'lidgazcraft:tool_candy': 1000, 'lidgazcraft:rare_tool_candy': -1 }
Object.keys(TKL_CANDY).forEach(function (id) {
  ItemEvents.rightClicked(id, function (event) {
    try {
      var player = event.player
      if (!player || String(event.hand) !== 'MAIN_HAND') return
      var tool = player.getOffhandItem()
      if (!tklEligible(tool)) {
        player.setStatusMessage(Text.red('Hold a Tinkers tool, weapon or armor piece in your off hand.'))
        return
      }
      var data = TKL_ToolStack.from(tool).getPersistentData()
      var xp = TKL_CANDY[id] > 0 ? TKL_CANDY[id]
        : Math.max(1, tklNeed(data.getInt(TKL_KEY_LEVEL)) - data.getInt(TKL_KEY_XP))
      tklApply({ player: player, stack: tool, slot: 'offhand', xp: xp, boss: 0 })
      if (!player.isCreative()) event.item.shrink(1)
      player.setStatusMessage(Text.green('+' + xp + ' tool XP'))
      event.cancel()
    } catch (e) { tklWarn('candy', e) }
  })
})
