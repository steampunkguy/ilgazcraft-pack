// No Create Wizardry "Depletion" after dying (user, 2026-12-12: "remove the create mana depletion you get when you die").
// The mod has no config for it, so: strip the effect when a player respawns, and refuse it for RESPAWN_GRACE_MS
// afterwards (in case the mod applies it a little later). Depletion from anything else (e.g. the Mana Siphon) still works.
// Startup script: needs a game restart, not /reload.

var ND_RESPAWN_GRACE_MS = 60000
var ND_EFFECT_ID = 'create_wizardry:depletion'
var ND_ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
var ND_BuiltInRegistries = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
var ND_RL = ND_ResourceLocation.parse(ND_EFFECT_ID)
var ND_respawnedAt = {} // player UUID text -> Date.now() at respawn (java.lang.System is blocked by KubeJS's class filter)
var ND_FAILED = false

function ndIsDepletion(holder) {
  try { return holder != null && holder.is(ND_RL) } catch (e) { return false }
}

// a respawn makes a new player object (new entity id), so key by account: KubeJS hides getUUID() on ServerPlayer
// ("Cannot find function getUUID", 2026-12-13), so try its own names first, then the player name
function ndKey(p) {
  try { return String(p.getUuid()) } catch (e) {}
  try { if (p.uuid != null) return String(p.uuid) } catch (e) {}
  try { return String(p.getScoreboardName()) } catch (e) {}
  return String(p.getName().getString())
}

function ndWarn(e) {
  if (!ND_FAILED) { ND_FAILED = true; console.error('[packtweaks] no_death_depletion error (now silent): ' + e) }
}

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerRespawnEvent', function (event) {
    try {
      var p = event.getEntity()
      ND_respawnedAt[ndKey(p)] = Date.now()
      var h = ND_BuiltInRegistries.MOB_EFFECT.getHolder(ND_RL)
      if (h.isPresent()) p.removeEffect(h.get())
    } catch (e) { ndWarn(e) }
  })
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.MobEffectEvent$Applicable', function (event) {
    try {
      var p = event.getEntity()
      if (!p || !p.isPlayer()) return
      if (!ndIsDepletion(event.getEffectInstance().getEffect())) return
      var t = ND_respawnedAt[ndKey(p)]
      if (t == null || Date.now() - t > ND_RESPAWN_GRACE_MS) return
      event.setResult(Java.loadClass('net.neoforged.neoforge.event.entity.living.MobEffectEvent$Applicable$Result').DO_NOT_APPLY)
    } catch (e) { ndWarn(e) }
  })
} catch (e) { console.error('[packtweaks] no_death_depletion not registered: ' + e) }
