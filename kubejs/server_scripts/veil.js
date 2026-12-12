// The Veil (2026-12-12): the magic dimension packtweaks:the_veil. "The Veil" is the final name (user, 2026-12-12); every visible name is in
// kubejs/assets/packtweaks/lang/en_us.json. Built by pack_tools/structures/veil_dimension.py; see PROGRESSION_DRAFT.md
// "Magic dimension: The Veil (2026-12-12)".
//
// Difficulty is by biome (user, 2026-12-12). VEIL_BIOME_TIERS is the one table for it: mob_scaling.js uses it (a mob
// spawning in the Veil is at least the tier of its biome), and the pack tools read it between the BEGIN/END lines
// (veil_dimension.py checks every Veil biome has a tier; magic_worldgen.py and graph/magic_loot_cap.py give each magic
// structure the lowest tier of its biomes and cap its chests to that). Change a number here, then rerun
// magic_worldgen.py and magic_loot_cap.py (see the draft). Order follows the old Atlantis regions: Ars and the meadows
// first, ElementalCraft/Astral, the dark woods, Goety's peaks and the tainted lands, Thaumaturge's forests last.
// BEGIN VEIL_BIOME_TIERS
var VEIL_BIOME_TIERS = {
  'ars_nouveau:archwood_forest': 2,
  'ars_elemental:cascading_forest': 2,
  'environmental:blossom_valleys': 2,
  'natures_spirit:lavender_fields': 2,
  'natures_spirit:marigold_meadows': 2,
  'natures_spirit:carnation_fields': 2,
  'packtweaks:veil_sea': 2,
  'packtweaks:veil_deep_sea': 2,
  'packtweaks:veil_river': 2,
  'ars_elemental:flourishing_forest': 3,
  'integrateddynamics:meneglin': 3,
  'ars_elemental:vexing_caves': 3,
  'ars_elemental:blazing_forest': 4,
  'ars_elemental:flashing_forest': 4,
  'yungscavebiomes:frosted_caves': 4,
  'ars_zero:blight_forest': 5,
  'atmospheric:grimwoods': 5,
  'yungscavebiomes:lost_caves': 5,
  'evilcraft:degraded': 6,
  'goety:windswept_peaks': 7,
  'thaumaturge:tainted_lands': 7,
  'thaumaturge:eerie': 8,
  'thaumaturge:magical_forest': 8,
  'thaumaturge:magical_forest_caves': 8
}
// END VEIL_BIOME_TIERS
var VEIL_DIM = 'packtweaks:the_veil'
var VEIL_FLOOR = 2   // the whole dimension is at least Tier 2 (the key needs a Tier 2 material; tier_locks_native.js)
// where players arrive: the nearest of these (Tier 2 land) to 0,0
var VEIL_ARRIVAL_BIOMES = ['ars_nouveau:archwood_forest', 'ars_elemental:cascading_forest', 'environmental:blossom_valleys',
  'natures_spirit:lavender_fields', 'natures_spirit:marigold_meadows', 'natures_spirit:carnation_fields']

var VL_BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
var VL_Heightmap = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')

function vlDimId(level) {
  // KubeJS turns Level.dimension into a property (the dimension id), hiding the vanilla method
  try { return String(level.getDimension()) } catch (x) {}
  try { return String(level.dimension) } catch (x) {}
  return String(level.dimension().location())
}

function vlHolderId(h) {
  try { return String(h.getRegisteredName()) } catch (x) {}
  try { return String(h.unwrapKey().get().location()) } catch (x) {}
  return ''
}

// Tier of the biome at x y z in the Veil (VEIL_FLOOR for a biome not in the table). Called by mob_scaling.js.
function veilBiomeTier(level, x, y, z) {
  var id = vlHolderId(level.getBiome(VL_BlockPos.containing(x, y, z)))
  return Math.max(VEIL_FLOOR, VEIL_BIOME_TIERS[id] || 0)
}

// The biome the generator puts at x z near sea level, without loading the chunk.
function vlNoiseBiome(level, x, z) {
  var cs = level.getChunkSource()
  return vlHolderId(cs.getGenerator().getBiomeSource().getNoiseBiome(x >> 2, 70 >> 2, z >> 2, cs.randomState().sampler()))
}

function vlFindArrival(level) {
  var ok = {}
  VEIL_ARRIVAL_BIOMES.forEach(function (b) { ok[b] = true })
  try {
    if (ok[vlNoiseBiome(level, 0, 0)]) return [0, 0]
    for (var r = 96; r <= 6000; r += 96) {
      var steps = Math.max(8, Math.floor(r / 48))
      for (var i = 0; i < steps; i++) {
        var a = 2 * Math.PI * i / steps
        var x = Math.round(r * Math.cos(a)), z = Math.round(r * Math.sin(a))
        if (ok[vlNoiseBiome(level, x, z)]) return [x, z]
      }
    }
  } catch (e) { console.error('[packtweaks] Veil arrival search failed, using 0,0: ' + e) }
  return [0, 0]
}

// The arrival point (found and built once, kept in the server's persistent data): a mossy stone landing with lanterns.
function vlArrival(server, level) {
  var pd = server.persistentData
  if (pd.contains('veil_arrival_y')) return [pd.getInt('veil_arrival_x'), pd.getInt('veil_arrival_y'), pd.getInt('veil_arrival_z')]
  var xz = vlFindArrival(level)
  var x = xz[0], z = xz[1]
  var y = Math.max(level.getHeight(VL_Heightmap.MOTION_BLOCKING_NO_LEAVES, x, z), 64)
  for (var dx = -3; dx <= 3; dx++) {
    for (var dz = -3; dz <= 3; dz++) {
      var corner = Math.abs(dx) == 3 && Math.abs(dz) == 3
      var edge = Math.abs(dx) == 3 || Math.abs(dz) == 3
      level.getBlock(x + dx, y - 1, z + dz).set(dx == 0 && dz == 0 ? 'minecraft:chiseled_stone_bricks'
        : (edge ? 'minecraft:mossy_stone_bricks' : ((dx + dz) % 2 == 0 ? 'minecraft:stone_bricks' : 'minecraft:cracked_stone_bricks')))
      level.getBlock(x + dx, y - 2, z + dz).set('minecraft:cobblestone')
      for (var h = 0; h < 4; h++) level.getBlock(x + dx, y + h, z + dz).set('minecraft:air')
      if (corner) {
        level.getBlock(x + dx, y, z + dz).set('minecraft:mossy_cobblestone_wall')
        level.getBlock(x + dx, y + 1, z + dz).set('minecraft:soul_lantern')
      }
    }
  }
  pd.putInt('veil_arrival_x', x)
  pd.putInt('veil_arrival_y', y)
  pd.putInt('veil_arrival_z', z)
  return [x, y, z]
}

// Cross-dimension teleport through the vanilla command: KubeJS hides getYRot/getXRot (playtest 2026-12-12, the key
// failed with "Cannot find function getYRot"), and /tp keeps the player's facing anyway.
function vlTeleport(server, player, dim, x, y, z) {
  var id
  try { id = String(player.getStringUuid()) } catch (e) { id = String(player.getStringUUID()) }
  server.runCommandSilent('execute in ' + dim + ' run tp ' + id + ' ' + x + ' ' + y + ' ' + z)
}

ItemEvents.rightClicked('packtweaks:veil_key', function (event) {
  var player = event.player
  var server = event.server
  if (!player || !server) return
  try {
    var here = vlDimId(event.level)
    var pd = player.persistentData
    if (here === VEIL_DIM) {
      // back to where the player came from (or the Overworld spawn)
      var target = pd.contains('veil_ret_dim') ? server.getLevel(String(pd.getString('veil_ret_dim'))) : null
      if (target && pd.contains('veil_ret_y')) {
        vlTeleport(server, player, String(pd.getString('veil_ret_dim')), pd.getDouble('veil_ret_x'), pd.getDouble('veil_ret_y'),
          pd.getDouble('veil_ret_z'))
      } else {
        var ow = server.getOverworld()
        var sp = ow.getSharedSpawnPos()
        var sy = ow.getHeight(VL_Heightmap.MOTION_BLOCKING_NO_LEAVES, sp.getX(), sp.getZ())
        vlTeleport(server, player, 'minecraft:overworld', sp.getX() + 0.5, sy, sp.getZ() + 0.5)
      }
    } else {
      var veil = server.getLevel(VEIL_DIM)
      if (!veil) { player.tell(Text.translate('message.packtweaks.veil_missing')); return }
      var at = vlArrival(server, veil)
      pd.putString('veil_ret_dim', here)
      pd.putDouble('veil_ret_x', player.x)
      pd.putDouble('veil_ret_y', player.y)
      pd.putDouble('veil_ret_z', player.z)
      vlTeleport(server, player, VEIL_DIM, at[0] + 0.5, at[1], at[2] + 0.5)
      // the Tier 2 dimension lock (tier_locks_native.js) can cancel the trip: only greet players who arrived
      if (vlDimId(player.getLevel()) === VEIL_DIM) player.tell(Text.translate('message.packtweaks.veil_arrived'))
    }
    player.addItemCooldown(event.item.getItem(), 100)
  } catch (e) {
    console.error('[packtweaks] Veil key failed: ' + e)
  }
  event.cancel()   // outside the try: cancel() exits by throwing, which the catch would log as a failure
})
