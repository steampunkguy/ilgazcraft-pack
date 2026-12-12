// Tinkers x magic, idea 5 (pack design: PROGRESSION_DRAFT.md, gear section 6).
// The packtweaks modifiers below are empty "marker" modifiers (kubejs/data/packtweaks/tinkering/modifiers);
// this script gives them their effect: a Tinkers tool or armor piece you hold or wear repairs itself
// from a magic mod's resource.
//   mana_mending  Botania mana from mana tablets / rings in your inventory
//   bloodbound    Neo Vitae Anima (Blood Magic LP) from your soul network
//   soul_mending  Goety soul energy
//   starlit       free, under the open night sky (Astral Sorcery flavour)
// Each level repairs 1 durability per check. Costs are per durability point.
//
// 2026-12-06: var only (Rhino's block-level const/let misbehave), TMH_ names (server scripts share one scope),
// and KubeJS names: Entity.level() is hidden (getLevel), Level.getGameTime is getTime. The old version timed its
// checks with player.age, which scripts don't have, so it never repaired anything.

var TMH_ToolStack = Java.loadClass('slimeknights.tconstruct.library.tools.nbt.ToolStack')
var TMH_ToolDamageUtil = Java.loadClass('slimeknights.tconstruct.library.tools.helper.ToolDamageUtil')
var TMH_ModifierId = Java.loadClass('slimeknights.tconstruct.library.modifiers.ModifierId')
var TMH_EquipmentSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')

var TMH_MOD = {
  mana: new TMH_ModifierId('packtweaks', 'mana_mending'),
  anima: new TMH_ModifierId('packtweaks', 'bloodbound'),
  souls: new TMH_ModifierId('packtweaks', 'soul_mending'),
  star: new TMH_ModifierId('packtweaks', 'starlit')
}
var TMH_KEYS = ['mana', 'anima', 'souls', 'star']
var TMH_COST = { mana: 60, anima: 25, souls: 1 }
var TMH_CHECK_TICKS = 20      // mana / anima / souls: once a second
var TMH_STAR_TICKS = 40       // starlit: every 2 seconds

// Botania Revived's package
var TMH_ManaItemHandler = Platform.isLoaded('botania') ? Java.loadClass('velrondevs.botania.api.mana.ManaItemHandler') : null
var TMH_AnimaHelper = Platform.isLoaded('neovitae') ? Java.loadClass('com.breakinblocks.neovitae.util.helper.AnimaHelper') : null
var TMH_AnimaTicket = Platform.isLoaded('neovitae') ? Java.loadClass('com.breakinblocks.neovitae.api.soul.AnimaTicket') : null
var TMH_SEHelper = Platform.isLoaded('goety') ? Java.loadClass('com.Polarice3.Goety.utils.SEHelper') : null

var TMH_SLOTS = [TMH_EquipmentSlot.MAINHAND, TMH_EquipmentSlot.OFFHAND, TMH_EquipmentSlot.HEAD, TMH_EquipmentSlot.CHEST,
  TMH_EquipmentSlot.LEGS, TMH_EquipmentSlot.FEET]
var TMH_warned = {}
function tmhWarnOnce(key, e) {
  if (TMH_warned[key]) return
  TMH_warned[key] = true
  console.error('[packtweaks] Tinkers magic hook "' + key + '" failed and will keep being skipped silently: ' + e)
}

function tmhLevel(player) {
  try { if (typeof player.getLevel === 'function') return player.getLevel() } catch (e) {}
  try { return player.level() } catch (e) {}
  return null
}

// The server's game time, the same clock for every player (KubeJS name first, vanilla name as fallback).
function tmhNow(level) {
  try { if (typeof level.getTime === 'function') return Number(level.getTime()) } catch (e) {}
  try { return Number(level.getGameTime()) } catch (e) {}
  return -1
}

function tmhTryRepair(player, level, stack, tool, key, modLevel) {
  var n = Math.min(modLevel, tool.getDamage())
  if (n <= 0) return false
  try {
    if (key === 'mana') {
      if (!TMH_ManaItemHandler) return false
      if (!TMH_ManaItemHandler.instance().requestManaExactForTool(stack, player, TMH_COST.mana * n, true)) return false
    } else if (key === 'anima') {
      if (!TMH_AnimaHelper) return false
      var anima = TMH_AnimaHelper.getAnima(player)
      var animaCost = TMH_COST.anima * n
      if (anima == null || anima.getCurrentEV() < animaCost) return false
      anima.syphon(TMH_AnimaTicket.create(animaCost))
    } else if (key === 'souls') {
      if (!TMH_SEHelper) return false
      var soulCost = TMH_COST.souls * n
      if (TMH_SEHelper.getSoulAmountInt(player) < soulCost) return false
      TMH_SEHelper.decreaseSouls(player, soulCost)
    } else if (key === 'star') {
      if (!level.isNight() || !level.canSeeSky(player.blockPosition().above())) return false
    }
    TMH_ToolDamageUtil.repair(tool, n)
    return true
  } catch (e) {
    tmhWarnOnce(key, e)
    return false
  }
}

PlayerEvents.tick(function (event) {
  var player = event.player
  var level = tmhLevel(player)
  if (!level || level.isClientSide()) return
  var now = tmhNow(level)
  if (now < 0) { tmhWarnOnce('clock', 'no game time'); return }
  var doCheck = now % TMH_CHECK_TICKS === 0
  var doStar = now % TMH_STAR_TICKS === 0
  if (!doCheck && !doStar) return

  for (var s = 0; s < TMH_SLOTS.length; s++) {
    var stack = player.getItemBySlot(TMH_SLOTS[s])
    if (stack.isEmpty() || !stack.isDamaged()) continue
    if (String(stack.id).indexOf('tconstruct:') !== 0) continue
    var tool = null
    try { tool = TMH_ToolStack.from(stack) } catch (e) { tmhWarnOnce('toolstack', e); continue }
    for (var k = 0; k < TMH_KEYS.length; k++) {
      var key = TMH_KEYS[k]
      if (key === 'star' ? !doStar : !doCheck) continue
      var modLevel = tool.getModifierLevel(TMH_MOD[key])
      if (modLevel > 0 && tmhTryRepair(player, level, stack, tool, key, modLevel)) break  // one resource per item per check
    }
  }
})
