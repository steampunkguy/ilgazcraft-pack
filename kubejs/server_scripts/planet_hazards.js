// Planet hazards (2026-12-08). NTM Space already handles air (airless worlds need oxygen and a sealed suit) and Eve's
// acid; this adds temperature on top:
//   heat: Moho (next to the sun)          cold: Dres and Thatmo (far out)
// Without a full suit made for it (all four pieces in item tag packtweaks:hazard_suit/heat or /cold, any mix), a
// player takes 3 magic damage every 2 seconds (armor and Fire Resistance don't help), with burning or freezing looks.
// Safe: creative/spectator, inside a sealed breathable NTM base, and aboard a sheltered ship (NTM's own rules).
// Listed in the Field Guide, "How progression works" > "Surviving space".

var PH_HAZARDS = {
  'ntmspace:moho': 'heat',
  'ntmspace:dres': 'cold',
  'ntmspace:thatmo': 'cold'
}
var PH_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var PH_Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var PH_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var PH_Slot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
var PH_SLOTS = [PH_Slot.HEAD, PH_Slot.CHEST, PH_Slot.LEGS, PH_Slot.FEET]
var PH_SUITS = {
  heat: PH_TagKey.create(PH_Registries.ITEM, PH_RL.parse('packtweaks:hazard_suit/heat')),
  cold: PH_TagKey.create(PH_Registries.ITEM, PH_RL.parse('packtweaks:hazard_suit/cold'))
}
var PH_MSG = {
  heat: '§cMoho\'s heat is cooking you. You need a full heat suit (HBM asbestos, HEV or power armour, MekaSuit, NuclearCraft HEV).',
  cold: '§bThe cold here is freezing you. You need a full cold suit (HBM environment suit, HEV or power armour, MekaSuit, NuclearCraft HEV).'
}
var PH_Breathing = null, PH_Atmo = null
try {
  PH_Breathing = Java.loadClass('com.ntmspace.breathing.Breathing')
  PH_Atmo = Java.loadClass('com.ntmspace.atmosphere.AtmosphereHandler')
} catch (e) { console.error('[packtweaks] planet hazards: NTM Space breathing not found, sealed bases not checked: ' + e) }
var PH_FAILED = false

function phDim(player) {
  try { return String(player.level.dimension) } catch (x) {}
  return ''
}

function phSheltered(player) {
  if (!PH_Breathing) return false
  try { if (PH_Breathing.SHELTERED_VEHICLE && PH_Breathing.SHELTERED_VEHICLE.test(player)) return true } catch (x) {}
  try { return PH_Atmo.canBreathe(PH_Breathing.getAtmosphere(player)) } catch (x) {}
  return false
}

function phSuited(player, kind) {
  for (var i = 0; i < PH_SLOTS.length; i++) {
    var st = player.getItemBySlot(PH_SLOTS[i])
    if (st.isEmpty() || !st['is(net.minecraft.tags.TagKey)'](PH_SUITS[kind])) return false
  }
  return true
}

PlayerEvents.tick(function (event) {
  var player = event.player
  if (PH_now(player) % 40 !== 0) return
  try {
    var kind = PH_HAZARDS[phDim(player)]
    if (!kind || player.isCreative() || player.isSpectator()) return
    if (phSuited(player, kind) || phSheltered(player)) return
    player.hurt(player.damageSources().magic(), 3)
    if (kind === 'heat') {
      player.setRemainingFireTicks(Math.max(player.getRemainingFireTicks(), 30))
    } else {
      player.setTicksFrozen(Math.max(player.getTicksFrozen(), player.getTicksRequiredToFreeze() + 40))
      player.potionEffects.add('minecraft:slowness', 60, 1, false, false)
    }
    player.setStatusMessage(PH_MSG[kind])
  } catch (e) {
    if (!PH_FAILED) { PH_FAILED = true; console.error('[packtweaks] planet hazard error (now silent): ' + e) }
  }
})

// Game time for tick-spaced checks: scripts have no player.age (it is undefined, so "age % n !== 0" skipped every
// tick and this handler never ran; found by the bots 2026-12-16). KubeJS names first, vanilla as fallback.
function PH_now(p) {
  var l = null
  try { l = p.getLevel() } catch (e) {}
  if (!l) { try { l = p.level() } catch (e) {} }
  if (!l) return 0
  try { if (typeof l.getTime === 'function') return Number(l.getTime()) } catch (e) {}
  try { return Number(l.getGameTime()) } catch (e) {}
  return 0
}
