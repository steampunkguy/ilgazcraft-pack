// Excessive Utilities spikes deal 10x damage to mobs (2026-12-21, user: "10x spike damge"; iron spikes did 4 a hit,
// which mob tier health and armour made close to nothing). Players still take the mod's own damage.
// The mod hardcodes its damage per spike (wooden 1, stone 2, iron 4, golden 2, diamond 8, netherite 10) and hits
// once every 10 ticks. Wooden to golden hit with the cactus damage type, so a hit counts only while the mob touches an
// excessive_utilities spike (real cacti and Cyclic's spikes use the same type and stay as they are). Diamond and
// netherite hit as the fake player EU_SpikeBlock_Killer.
// Wooden spikes are left at 1x: the mod keeps them non-lethal by comparing health with its own 1 damage, which 10x
// would get around. Hits of 1,000,000 or more (the creative spike's Float.MAX) are left alone: x10 made it Infinity and
// Apothic Attributes' armour maths crashed the server on it. KubeJS renames DamageSource.getMsgId() to getType().
var SPK_FACTOR = 10
var SPK_FAKE = 'EU_SpikeBlock_Killer'
var SPK_BLOCKS = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').BLOCK
var SPK_BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
var SPK_FAILED = false

function spkSourceEntity(source) {
  try { if (typeof source.getActual === 'function') return source.getActual() } catch (x) {}
  try { return source.getEntity() } catch (x) {}
  return null
}

function spkMsgId(src) {
  try { if (typeof src.getType === 'function') return String(src.getType()) } catch (x) {}
  try { return String(src.getMsgId()) } catch (x) {}
  return ''
}

function spkIsFake(e) {
  if (!e) return false
  try { return String(e.getGameProfile().getName()) === SPK_FAKE } catch (x) {}
  return false
}

function spkTouchesSpike(entity) {
  var level = null
  try { level = entity.getLevel() } catch (x) {}
  if (level == null) level = entity.level()
  var bb = entity.getBoundingBox().inflate(0.05)
  var x0 = Math.floor(bb.minX), y0 = Math.floor(bb.minY), z0 = Math.floor(bb.minZ)
  var x1 = Math.floor(bb.maxX), y1 = Math.floor(bb.maxY), z1 = Math.floor(bb.maxZ)
  for (var x = x0; x <= x1; x++)
    for (var y = y0; y <= y1; y++)
      for (var z = z0; z <= z1; z++) {
        var id = String(SPK_BLOCKS.getKey(level.getBlockState(new SPK_BlockPos(x, y, z)).getBlock()))
        if (id.indexOf('excessive_utilities:') === 0 && /_spike$/.test(id) && id !== 'excessive_utilities:creative_spike' && id !== 'excessive_utilities:wooden_spike') return true
      }
  return false
}

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
    try {
      var target = event.getEntity()
      if (!target || target.isPlayer()) return
      var src = event.getSource()
      if (!(event.getAmount() < 1000000)) return
      var hit = false
      if (spkIsFake(spkSourceEntity(src))) hit = true
      else if (spkMsgId(src) === 'cactus') hit = spkTouchesSpike(target)
      if (hit) event.setAmount(event.getAmount() * SPK_FACTOR)
    } catch (e) {
      if (!SPK_FAILED) { SPK_FAILED = true; console.error('[packtweaks] spike damage error (now silent): ' + e) }
    }
  })
} catch (e) {
  console.error('[packtweaks] spike damage not registered: ' + e)
}
