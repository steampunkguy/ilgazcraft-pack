// Tier locks that need NeoForge events (2026-12-05). Tiers come from player stages
// set in server_scripts/tier_locks.js (tier_2 ... tier_8), the first time a player holds a gate material.

// Dimensions, from the draft's "Dimension unlocked" lines and D9/D10.
// The Aether stays open: two Tier 2 materials (zanite, enchanted gravitite) come from it.
var DIM_TIERS = {
  'twilightforest:twilight_forest': 2,
  'undergarden:undergarden': 3,
  'deeperdarker:otherside': 3,
  'eternal_starlight:starlight': 6,
  // added 2026-12-05 (judgement calls, see the draft): late dimensions from gated mods
  'nuclearcraft:wasteland': 5,                  // NuclearCraft is a T5 mod (Dark Souls Expansion's Lordran was here; mod cut 2026-12-06)
  'thaumaturge_tinkerer:bedrock': 5,
  'mahoutsukai:reality_marble': 6,              // backstop for the T6 Reality Marble scroll
  'thaumaturge:outer_lands': 6,                // Thaumaturge's endgame, like Astral/Malum endgame at T6
  // Macabre (added 2026-12-06): its crystal is locked below (EARLY_ITEM_LOCKS); these are the backstop.
  'macabre:the_pit': 4,
  'macabre:limbo': 4,                          // only reached with Macabre's limbo test item
  'packtweaks:the_veil': 2                     // the magic dimension (2026-12-12), entered with the Veil Key
}
// Antarchy's own worlds: Tier 2 since 2026-12-09 (their castles and dungeons hand out Tier 3 uranium, titanium and
// Ultimate gear; a Tier 2 place is right for Tier 3 loot).
// Left open on purpose: Create Abyss (submarine diving),
// Witchery dream/nightmare/mirror worlds and Neo Vitae dungeon (the mods' own rituals), pocket dimensions.
// Space on NTM only (2026-12-07): Cosmonautics and Ad Astra are out. Sable ships fly to NTM Space's planets with
// HBM Continuum Space: Flight (the Orbital Station Computer and a planet drive, then up past Y=900). Each planet has
// its own tier, nearest first: orbit, Mun and Minmus 5; Duna, Ike and Moho 6; Eve, Dres, Laythe, Tekto, Thatmo 7.
// Same split in pack_tools/graph/tier_solve.py (DIM_FLOOR) and server_scripts/tinkers_leveling.js.
var NTM_PLANET_TIERS = { 'orbit': 5, 'mun': 5, 'minmus': 5, 'duna': 6, 'ike': 6, 'moho': 6,
  'eve': 7, 'dres': 7, 'laythe': 7, 'tekto': 7, 'thatmo': 7 }
for (var ntmPlanet in NTM_PLANET_TIERS) DIM_TIERS['ntmspace:' + ntmPlanet] = NTM_PLANET_TIERS[ntmPlanet]
var DIM_NAMESPACE_TIERS = { 'ntmspace': 7,   // any NTM world not listed above
  'antarchy': 2,  // Antarchy's worlds (2026-12-09)
  'infinity': 7 } // Infinite Dimensions (book-in-portal random worlds, also Antarchy's rainbow ant worlds): D1 says T7+
var IP_MULTIBLOCK_TIER = 2 // Immersive Petroleum is a T2 tech mod

function tierFor(dimId) {
  if (DIM_TIERS[dimId]) return DIM_TIERS[dimId]
  return DIM_NAMESPACE_TIERS[dimId.split(':')[0]] || 0
}

var WARN_LAST = {} // player|thing -> ms; holding right-click repeated the message every 4 ticks (bot test 2026-12-15)
function warnLocked(player, what, tier) {
  try {
    var key = String(player.getScoreboardName()) + '|' + String(what), now = Date.now()
    if (WARN_LAST[key] && now - WARN_LAST[key] < 2000) return
    WARN_LAST[key] = now
  } catch (e) {}
  try { player.tell('§c' + what + ' needs Tier ' + tier + '. Hold any Tier ' + tier + ' material once to unlock it (its tooltip says "Tier ' + tier + ' material").') } catch (e) {}
}

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.entity.EntityTravelToDimensionEvent', function (event) {
    try { dimLock(event) } catch (e) { console.error('[packtweaks] dimension lock error: ' + e) }
  })
} catch (e) {
  console.error('[packtweaks] dimension tier lock not registered: ' + e)
}

function dimLock(event) {
    var player = event.getEntity()
    if (!player || !player.isPlayer() || player.isCreative()) return
    var dim = String(event.getDimension().location())
    var tier = tierFor(dim)
    if (tier && !player.stages.has('tier_' + tier)) {
      event.setCanceled(true)
      warnLocked(player, 'This dimension', tier)
      rescueFromShip(player)
    }
}

// A ship flight moves everyone aboard; if the lock refuses one passenger, they could be left behind high in the sky.
// Space: Flight rolls the trip back itself (draft, space rebuild point 6); this is the backstop. Put them on the
// ground at world spawn.
function rescueFromShip(player) {
  var here = ''
  try { here = String(player.level().dimension().location()) } catch (x) { try { here = String(player.level.dimension) } catch (y) {} }
  var high = false
  try { high = player.getY() > 1000 } catch (x) {}
  if (!high) return
  var server = player.getServer()
  var cmd = 'execute in minecraft:overworld run spreadplayers ~ ~ 0 1 false ' + player.getScoreboardName()
  var run = function () {
    try { server.runCommandSilent(cmd) } catch (x) {
      try { server.getCommands().performPrefixedCommand(server.createCommandSourceStack().withSuppressedOutput(), cmd) } catch (y) {
        console.error('[packtweaks] ship rescue failed: ' + y) } }
    try { player.tell('§eYou were left behind by the ship and brought back to the ground at world spawn.') } catch (z) {}
  }
  try { server.scheduleInTicks(1, run) } catch (x) { run() }
}

// Items stopped before their mod's own right-click handler sees the click (2026-12-06). These mods handle
// the click in their own event listener at normal priority and cancel the event themselves, so the
// LOCKED_ITEMS check in server_scripts/tier_locks.js may come too late:
// - Crystalized Blood: Macabre takes the crystal and gives a cracked one even when the dimension lock
//   above stops the trip, so a locked click would just destroy it.
// - Marrow Wings: Macabre's launch and glide (the flight table puts gliding at T4).
// Listed in USE_TIERS in client_scripts/tier_tooltips.js too, for the tooltip.
var EARLY_ITEM_LOCKS = { 'macabre:crystalized_blood': 4, 'macabre:marrow_wings': 4, 'macabre:limbo_tp': 4 }
var TL_EventPriority = Java.loadClass('net.neoforged.bus.api.EventPriority')

try {
  NativeEvents.onEvent(TL_EventPriority.HIGHEST, 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem', function (event) {
    try { earlyItemLock(event) } catch (e) { console.error('[packtweaks] early item lock error: ' + e) }
  })
} catch (e) {
  console.error('[packtweaks] early item lock not registered: ' + e)
}

// Locked held items used on a block (2026-12-16): deny only the item's use, never the block's, so a chest or bed still
// opens while you hold a locked broom; where the block does nothing, the item's use is refused and the right-click
// item check in server_scripts/tier_locks.js shows the lock message. Lists come from that script via global.
var TL_TriState = Java.loadClass('net.neoforged.neoforge.common.util.TriState')
global.tlHeldLocks = new (Java.loadClass('java.util.HashMap'))() // filled by server_scripts/tier_locks.js
try {
  NativeEvents.onEvent(TL_EventPriority.HIGHEST, 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock', function (event) {
    try { heldItemLock(event) } catch (e) { console.error('[packtweaks] held item lock error: ' + e) }
  })
  global.tlNativeHeld = true
} catch (e) {
  console.error('[packtweaks] held item lock not registered, the server script cancels the whole click instead: ' + e)
}

function heldItemLock(event) {
  if (event.getSide().isClient()) return
  var locks = global.tlHeldLocks
  if (!locks || !locks.get('items')) return
  var player = event.getEntity()
  if (!player || player.isCreative()) return
  var id = tlItemId(event.getItemStack())
  var tier = locks.get('onBlocks')[id] || locks.get('items')[id]
  if (!tier || player.stages.has('tier_' + tier)) return
  event.setUseItem(TL_TriState.FALSE)
}

function tlItemId(stack) {
  try { return String(stack.getItem().builtInRegistryHolder().key().location()) } catch (x) {}
  try { return String(stack.getId()) } catch (x) {}
  return ''
}

function earlyItemLock(event) {
    if (event.getSide().isClient()) return // Macabre's handlers act on the server only
    var player = event.getEntity()
    if (!player || player.isCreative()) return
    var stack = event.getItemStack()
    var tier = EARLY_ITEM_LOCKS[tlItemId(stack)]
    if (!tier || player.stages.has('tier_' + tier)) return
    event.setCanceled(true)
    var name = 'This item'
    try { name = String(stack.getHoverName().getString()).replace(/§./g, '') } catch (x) {} // Macabre's names carry colour codes
    warnLocked(player, name, tier)
}

// D11: the hardest mob mods don't spawn naturally near a player still in the Haven world tier,
// unless it's far from world spawn or outside the overworld. Spawners, structures, eggs and
// commands are untouched. World tiers: 0 Haven, 1 Frontier, 2 Ascent, 3 Summit, 4 Pinnacle.
var HARD_MOB_NAMESPACES = { 'mutantmonsters': 1, 'soulscraft_tarnished_legacy': 1, 'skarrier_mobs': 1 }  // Skarrier Mobs back 2026-12-07
var HARD_MOBS = {
  'born_in_chaos_v1:lord_pumpkinhead': 1, 'born_in_chaos_v1:lord_pumpkinhead_withouta_horse': 1,
  'born_in_chaos_v1:lord_the_headless': 1, 'born_in_chaos_v1:fallen_chaos_knight': 1
}
var HARD_MOB_FREE_DISTANCE = 3000 // blocks from world spawn where they spawn for anyone
var NATURAL_SPAWNS = { 'NATURAL': true, 'CHUNK_GENERATION': true, 'PATROL': true, 'EVENT': true }

// KubeJS replaces Entity.getType() with one that returns the id as text, so read the id either way.
var TL_ENTITY_REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
var TL_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
function tlEntityId(e) {
  var t = e.getType()
  try { return String(t.builtInRegistryHolder().key().location()) } catch (x) { return String(t) }
}
// KubeJS turns Level.dimension into a property (the dimension id), hiding the vanilla method.
function tlDimId(level) {
  try { return String(level.dimension().location()) } catch (x) {}
  return String(level.dimension)
}
function tlEntityType(e) {
  return TL_ENTITY_REG.get(TL_RL.parse(tlEntityId(e)))
}

var WorldTier = null
try { WorldTier = Java.loadClass('dev.shadowsoffire.apotheosis.tiers.WorldTier') } catch (e) {
  console.error('[packtweaks] Apotheosis WorldTier not found, D11 spawn gate off: ' + e)
}

try {
  if (WorldTier) NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.FinalizeSpawnEvent', function (event) {
    try { d11Gate(event) } catch (e) { // never let this break chunk generation
      if (!D11_FAILED) { D11_FAILED = true; console.error('[packtweaks] D11 spawn gate error (now silent): ' + e) }
    }
  })
} catch (e) {
  console.error('[packtweaks] D11 hard-mob spawn gate not registered: ' + e)
}

var D11_FAILED = false
function d11Gate(event) {
    if (!NATURAL_SPAWNS[String(event.getSpawnType())]) return
    var mob = event.getEntity()
    var id = tlEntityId(mob)
    var need = HARD_MOBS[id] || HARD_MOB_NAMESPACES[id.split(':')[0]]
    if (!need) return
    var level = event.getLevel().getLevel()
    if (tlDimId(level) !== 'minecraft:overworld') return
    var spawn = level.getSharedSpawnPos()
    var dx = event.getX() - spawn.getX(), dz = event.getZ() - spawn.getZ()
    if (dx * dx + dz * dz > HARD_MOB_FREE_DISTANCE * HARD_MOB_FREE_DISTANCE) return
    var player = level.getNearestPlayer(event.getX(), event.getY(), event.getZ(), 128, false)
    if (!player) return
    if (WorldTier.getTier(player).ordinal() < need) event.setSpawnCancelled(true)
}

try {
  NativeEvents.onEvent('blusunrize.immersiveengineering.api.multiblocks.MultiblockHandler$MultiblockFormEvent', function (event) {
    try { ipLock(event) } catch (e) { console.error('[packtweaks] IP multiblock lock error: ' + e) }
  })
} catch (e) {
  console.error('[packtweaks] Immersive Petroleum tier lock not registered: ' + e)
}

function ipLock(event) {
    var name = String(event.getMultiblock().getUniqueName())
    if (name.indexOf('immersivepetroleum:') !== 0) return
    var player = event.getEntity()
    if (!player || player.isCreative()) return
    if (!player.stages.has('tier_' + IP_MULTIBLOCK_TIER)) {
      event.setCanceled(true)
      warnLocked(player, 'Immersive Petroleum machines', IP_MULTIBLOCK_TIER)
    }
}

// ---------------------------------------------------------------- mining levels (2026-12-08)
// A 7-level mining ladder. Levels 1-3 are vanilla (stone, iron, diamond); 4-7 follow the pack's tiers:
//   4  netherite and Tier 2-3 tools        blocks: overworld titanium/tungsten/platinum/chromium/uranium ores,
//                                                  ores in Tier 3 dimensions (Undergarden, Otherside)
//   5  Tier 4 tools                        blocks: draconium ore, ores in Tier 4 dimensions (the Pit, Limbo)
//   6  Tier 5-6 tools                      blocks: HBM schrabidium/australium ores, ores in Tier 5-6 dimensions
//                                                  (orbit, Mun, Minmus, Duna, Ike, Moho, Wasteland, Eternal Starlight...)
//   7  Tier 7-8 tools (Draconic, ...)      blocks: ores in Tier 7 dimensions (Eve, Dres, Laythe, Tekto, Thatmo)
// Tools: item tags packtweaks:mining_level/4..7 (a tool in none keeps its vanilla level, at most 3), or a level set
// by Mining Reinforcement kits on an anvil (custom data packtweaks_mining_level; one level per kit, 4 to 7).
// Tinkers tools: their head's harvest tier (wood/gold 0, stone 1, iron 2, diamond 3, netherite 4); a netherite-tier
// tool then gains +1 at tool level 6, 9 and 12 (server_scripts/tinkers_leveling.js), up to 7. The levelling caps
// per tier (7 at Tier 4, 9 at Tier 5, 12 at Tier 7) keep that in step with the ladder.
// Blocks: block tags packtweaks:mining_level/4..6, and any block in #c:ores mined in a tier-locked dimension
// takes that dimension's level (tierFor above): Tier 3 -> 4, Tier 4 -> 5, Tier 5-6 -> 6, Tier 7+ -> 7.
// A too-low tool mines it slowly and drops nothing (the vanilla wrong-tool rule). Machines (drills, quarries,
// digital miner, fake players) have their own levels in the Lidgazcraft mod (pack_tools/lidgazcraft, MachineLevels).
// Same lists in client_scripts/mining_level_tooltips.js.
var ML_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var ML_Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var ML_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var ML_Component = Java.loadClass('net.minecraft.network.chat.Component')
var ML_ITEM_TAGS = [], ML_BLOCK_TAGS = []
for (var mlN = 7; mlN >= 4; mlN--) {
  ML_ITEM_TAGS.push([mlN, ML_TagKey.create(ML_Registries.ITEM, ML_RL.parse('packtweaks:mining_level/' + mlN))])
  if (mlN <= 6) ML_BLOCK_TAGS.push([mlN, ML_TagKey.create(ML_Registries.BLOCK, ML_RL.parse('packtweaks:mining_level/' + mlN))])
}
var ML_ORES = ML_TagKey.create(ML_Registries.BLOCK, ML_RL.parse('c:ores'))
var ML_TINKERS_HARVEST = ML_TagKey.create(ML_Registries.ITEM, ML_RL.parse('tconstruct:modifiable/harvest'))
var ML_TC_ToolStack = null, ML_TC_ToolStats = null
try {
  ML_TC_ToolStack = Java.loadClass('slimeknights.tconstruct.library.tools.nbt.ToolStack')
  ML_TC_ToolStats = Java.loadClass('slimeknights.tconstruct.library.tools.stat.ToolStats')
} catch (e) { console.error('[packtweaks] mining levels: Tinkers classes not found, Tinkers tools read as vanilla: ' + e) }
var ML_TC_KEY_LEVEL = ML_RL.parse('packtweaks:tl_level')
var ML_VANILLA_TIER = { 'minecraft:incorrect_for_wooden_tool': 0, 'minecraft:incorrect_for_gold_tool': 0,
  'minecraft:incorrect_for_stone_tool': 1, 'minecraft:incorrect_for_iron_tool': 2,
  'minecraft:incorrect_for_diamond_tool': 3, 'minecraft:incorrect_for_netherite_tool': 4 }
var ML_BLOCK_CACHE = {}
var ML_LAST_MSG = {}
var ML_FAILED = false

function mlDimLevel(tier) {
  if (tier >= 7) return 7
  if (tier >= 5) return 6
  if (tier === 4) return 5
  if (tier === 3) return 4
  return 0
}

function mlTinkersLevel(stack) {
  var tool = ML_TC_ToolStack.from(stack)
  var base = 3
  try { base = ML_VANILLA_TIER[String(tool.getStats().get(ML_TC_ToolStats.HARVEST_TIER).getIncorrectBlocksForDrops().location())] } catch (e) {}
  if (base === undefined) base = 3
  if (base < 4) return base
  var lvl = 0
  try { lvl = tool.getPersistentData().getInt(ML_TC_KEY_LEVEL) } catch (e) {}
  return Math.min(7, 4 + (lvl >= 6 ? 1 : 0) + (lvl >= 9 ? 1 : 0) + (lvl >= 12 ? 1 : 0))
}

// 0 = no ladder level (vanilla rules decide, up to 3)
function mlToolLevel(stack) {
  if (!stack || stack.isEmpty()) return 0
  if (ML_TC_ToolStack && stack['is(net.minecraft.tags.TagKey)'](ML_TINKERS_HARVEST)) return mlTinkersLevel(stack)
  var n = mlReinforced(stack)
  for (var i = 0; i < ML_ITEM_TAGS.length; i++) if (stack['is(net.minecraft.tags.TagKey)'](ML_ITEM_TAGS[i][1])) return Math.max(n, ML_ITEM_TAGS[i][0])
  return n
}

// ---- reinforcement kits: a kit on an anvil raises a tool one mining level (stored in the tool's custom data)
var ML_DC = Java.loadClass('net.minecraft.core.component.DataComponents')
var ML_CustomData = Java.loadClass('net.minecraft.world.item.component.CustomData')
var ML_CompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag')
var ML_Blocks = Java.loadClass('net.minecraft.world.level.block.Blocks')
var ML_KEY = 'packtweaks_mining_level'
var ML_KIT_COST = { 4: 8, 5: 12, 6: 18, 7: 25 }   // anvil XP levels
var ML_KIT_COLOR = { 4: 0xB8B8C8, 5: 0x6FD3A8, 6: 0xE8A33A, 7: 0xB35CFF }
var ML_KIT_TIER = { 4: 2, 5: 4, 6: 5, 7: 7 }

function mlReinforced(stack) {
  try {
    var cd = stack['get(net.minecraft.core.component.DataComponentType)'](ML_DC.CUSTOM_DATA)
    if (cd && cd.contains(ML_KEY)) return cd.copyTag().getInt(ML_KEY)
  } catch (e) {}
  return 0
}

// the level a kit can build on: the ladder level, or 3 for any other tool that mines like diamond (obsidian)
function mlBaseForKit(stack) {
  var n = mlToolLevel(stack)
  if (n) return n
  try { if (stack.isCorrectToolForDrops(ML_Blocks.OBSIDIAN.defaultBlockState())) return 3 } catch (e) {}
  return 0
}

StartupEvents.registry('item', function (event) {
  for (var lv = 4; lv <= 7; lv++) {
    event.create('packtweaks:mining_reinforcement_' + lv)
      .displayName('Mining Reinforcement ' + ['', '', '', '', 'IV', 'V', 'VI', 'VII'][lv])
      .texture('minecraft:item/netherite_upgrade_smithing_template')
      .color(0, ML_KIT_COLOR[lv])
      .rarity(lv >= 7 ? 'epic' : lv >= 5 ? 'rare' : 'uncommon')
      .tooltip('On an anvil: raises a mining level ' + (lv - 1) + ' tool to level ' + lv + ' (' + ML_KIT_COST[lv] + ' levels).')
      .tooltip('Works on any pickaxe-like tool that mines diamond-grade blocks; not on Tinkers tools (they level up instead).')
  }
})

try {
  NativeEvents.onEvent('net.neoforged.neoforge.event.AnvilUpdateEvent', function (event) {
    try { mlAnvil(event) } catch (e) { console.error('[packtweaks] mining reinforcement anvil error: ' + e) }
  })
} catch (e) {
  console.error('[packtweaks] mining reinforcement anvil not registered: ' + e)
}

function mlAnvil(event) {
  var left = event.getLeft(), right = event.getRight()
  if (left.isEmpty() || right.isEmpty()) return
  var m = /^packtweaks:mining_reinforcement_(\d)$/.exec(tlItemId(right))
  if (!m) return
  var kit = parseInt(m[1])
  if (ML_TC_ToolStack && left['is(net.minecraft.tags.TagKey)'](ML_TINKERS_HARVEST)) return
  if (mlBaseForKit(left) !== kit - 1) return
  var out = left.copy()
  out.setCount(1)
  var tag = new ML_CompoundTag()
  try {
    var cd = left['get(net.minecraft.core.component.DataComponentType)'](ML_DC.CUSTOM_DATA)
    if (cd) tag = cd.copyTag()
  } catch (e) {}
  tag.putInt(ML_KEY, kit)
  out['set(net.minecraft.core.component.DataComponentType,java.lang.Object)'](ML_DC.CUSTOM_DATA, ML_CustomData.of(tag))
  event.setOutput(out)
  event.setCost(ML_KIT_COST[kit])
  event.setMaterialCost(1)
}

function mlBlockLevel(state, dimId) {
  var block = state.getBlock()
  var id = String(block.builtInRegistryHolder().key().location())
  var key = id + '|' + dimId
  if (ML_BLOCK_CACHE[key] !== undefined) return ML_BLOCK_CACHE[key]
  var n = 0
  for (var i = 0; i < ML_BLOCK_TAGS.length; i++) if (state['is(net.minecraft.tags.TagKey)'](ML_BLOCK_TAGS[i][1])) { n = ML_BLOCK_TAGS[i][0]; break }
  if (state['is(net.minecraft.tags.TagKey)'](ML_ORES)) n = Math.max(n, mlDimLevel(tierFor(dimId)))
  ML_BLOCK_CACHE[key] = n
  return n
}

var ML_FakePlayer = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayer')
// a fake player (a machine) or any player object the server doesn't list as a connected player
function mlIsMachine(player) {
  if (player instanceof ML_FakePlayer) return true
  var server = null
  try { server = player.getServer() } catch (x) {}
  if (!server) return false  // client side: always the real local player
  // KubeJS hides getUUID() on ServerPlayer ("Cannot find function getUUID", 2026-12-15): this threw on
  // every check, so mining levels were never enforced. Look for the same object among connected players.
  var list = server.getPlayerList().getPlayers()
  for (var i = 0; i < list.size(); i++) if (list.get(i).equals(player)) return false
  return true
}

// a stable per-account key for the message cooldown (KubeJS renames the UUID getters)
function mlPlayerKey(p) {
  try { return String(p.getStringUuid()) } catch (x) {}
  try { if (p.uuid != null) return String(p.uuid) } catch (x) {}
  try { return String(p.getScoreboardName()) } catch (x) {}
  return String(p.getName().getString())
}

function mlPlayerDim(player) {
  try { return String(player.level().dimension().location()) } catch (x) {}
  try { return tlDimId(player.level) } catch (y) {}
  return ''
}

try {
  NativeEvents.onEvent(TL_EventPriority.LOW, 'net.neoforged.neoforge.event.entity.player.PlayerEvent$HarvestCheck', function (event) {
    try { miningLevelCheck(event) } catch (e) {
      if (!ML_FAILED) { ML_FAILED = true; console.error('[packtweaks] mining level check error (now silent): ' + e) }
    }
  })
} catch (e) {
  console.error('[packtweaks] mining levels not registered: ' + e)
}

function miningLevelCheck(event) {
  if (!event.canHarvest()) return  // only ever takes a harvest away, never grants one
  var player = event.getEntity()
  if (!player || player.isCreative()) return
  if (mlIsMachine(player)) return  // machines and fake players: the Lidgazcraft mod's machine levels decide
  var need = mlBlockLevel(event.getTargetBlock(), mlPlayerDim(player))
  if (need < 4) return
  var have = mlToolLevel(player.getMainHandItem())
  if (have >= need) return
  event.setCanHarvest(false)
  var server = null
  try { server = player.getServer() } catch (x) {}
  if (!server) return  // the client runs this check too (for mining speed); only the server sends the message
  var who = mlPlayerKey(player), now = Date.now()
  if (ML_LAST_MSG[who] && now - ML_LAST_MSG[who] < 3000) return
  ML_LAST_MSG[who] = now
  try {
    player.displayClientMessage(ML_Component.literal('§cThis needs a mining level ' + need + ' tool (yours: ' + (have || 'vanilla, 3 at most') +
      '). A tool\'s tooltip shows its mining level.'), true)
  } catch (x) {}
}
