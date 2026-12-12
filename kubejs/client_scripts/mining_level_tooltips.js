// Tooltips for the mining-level ladder (startup_scripts/tier_locks_native.js, "mining levels", 2026-12-08).
// Tools show their mining level; ores in packtweaks:mining_level/N show the level they need. Ores that take their
// level from a tier-locked dimension can't be told apart by item, so tools carry a short note about that instead.

var MLC_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var MLC_Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var MLC_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var MLC_BLOCKS = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').BLOCK
var MLC_ITEM_TAGS = [], MLC_BLOCK_TAGS = []
for (var mlcN = 7; mlcN >= 4; mlcN--) {
  MLC_ITEM_TAGS.push([mlcN, MLC_TagKey.create(MLC_Registries.ITEM, MLC_RL.parse('packtweaks:mining_level/' + mlcN))])
  if (mlcN <= 6) MLC_BLOCK_TAGS.push([mlcN, MLC_TagKey.create(MLC_Registries.BLOCK, MLC_RL.parse('packtweaks:mining_level/' + mlcN))])
}
// vanilla's own levels, so ores like diamond (iron tool = level 2) get a line too; same numbers as the tool levels below
;[[3, 'minecraft:needs_diamond_tool'], [2, 'minecraft:needs_iron_tool'], [1, 'minecraft:needs_stone_tool']].forEach(function (v) {
  MLC_BLOCK_TAGS.push([v[0], MLC_TagKey.create(MLC_Registries.BLOCK, MLC_RL.parse(v[1]))])
})
var MLC_TINKERS_HARVEST = MLC_TagKey.create(MLC_Registries.ITEM, MLC_RL.parse('tconstruct:modifiable/harvest'))
var MLC_TC_ToolStack = null, MLC_TC_ToolStats = null
try {
  MLC_TC_ToolStack = Java.loadClass('slimeknights.tconstruct.library.tools.nbt.ToolStack')
  MLC_TC_ToolStats = Java.loadClass('slimeknights.tconstruct.library.tools.stat.ToolStats')
} catch (e) {}
var MLC_KEY_LEVEL = MLC_RL.parse('packtweaks:tl_level')
var MLC_VANILLA_TIER = { 'minecraft:incorrect_for_wooden_tool': 0, 'minecraft:incorrect_for_gold_tool': 0,
  'minecraft:incorrect_for_stone_tool': 1, 'minecraft:incorrect_for_iron_tool': 2,
  'minecraft:incorrect_for_diamond_tool': 3, 'minecraft:incorrect_for_netherite_tool': 4 }
var MLC_WARNED = false

// Block id -> mining level it needs, from the block tags, built on first use after joining a world. Looked up by
// the stack's id, because handing an item or block object to the script engine makes it build a table of every
// method of that object's class; tooltips run for every item EMI shows, so that was thousands of classes and
// most of KubeJS's memory (2026-12-09 perf pass). Works for block items whose id is the block's id (nearly all).
var MLC_BLOCK_LEVELS = null
function mlcBlockLevels() {
  if (MLC_BLOCK_LEVELS) return MLC_BLOCK_LEVELS
  var map = {}
  for (var j = MLC_BLOCK_TAGS.length - 1; j >= 0; j--) {   // lowest level first, so the highest tag wins
    var it = MLC_BLOCKS.getTagOrEmpty(MLC_BLOCK_TAGS[j][1]).iterator()
    while (it.hasNext()) map[String(it.next().getRegisteredName())] = MLC_BLOCK_TAGS[j][0]
  }
  MLC_BLOCK_LEVELS = map
  return map
}
ClientEvents.loggedIn(function (event) { MLC_BLOCK_LEVELS = null })

function mlcIs(stack, tag) { return stack['is(net.minecraft.tags.TagKey)'](tag) }

var MLC_DC = Java.loadClass('net.minecraft.core.component.DataComponents')
// level set by a Mining Reinforcement kit (startup script, custom data packtweaks_mining_level)
function mlcReinforced(stack) {
  try {
    var cd = stack['get(net.minecraft.core.component.DataComponentType)'](MLC_DC.CUSTOM_DATA)
    if (cd && cd.contains('packtweaks_mining_level')) return cd.copyTag().getInt('packtweaks_mining_level')
  } catch (e) {}
  return 0
}

// same rule as mlTinkersLevel in the startup script
function mlcTinkers(stack) {
  var tool = MLC_TC_ToolStack.from(stack)
  var base = 3
  try { base = MLC_VANILLA_TIER[String(tool.getStats().get(MLC_TC_ToolStats.HARVEST_TIER).getIncorrectBlocksForDrops().location())] } catch (e) {}
  if (base === undefined) base = 3
  if (base < 4) return [base, base === 3 ? 'a netherite-tier head can reach 5-7 with tool levels 6, 9 and 12' : '']
  var lvl = 0
  try { lvl = tool.getPersistentData().getInt(MLC_KEY_LEVEL) } catch (e) {}
  var n = Math.min(7, 4 + (lvl >= 6 ? 1 : 0) + (lvl >= 9 ? 1 : 0) + (lvl >= 12 ? 1 : 0))
  var next = n >= 7 ? '' : '+1 at tool level ' + (n === 4 ? 6 : n === 5 ? 9 : 12)
  return [n, next]
}

ItemEvents.modifyTooltips(function (event) {
  event.modifyAll(function (tooltip) {
    tooltip.dynamic('packtweaks_mining_level')
  })
})

ItemEvents.dynamicTooltips('packtweaks_mining_level', function (event) {
  try {
    var stack = event.item
    if (stack.isEmpty()) return
    if (MLC_TC_ToolStack && mlcIs(stack, MLC_TINKERS_HARVEST)) {
      var t = mlcTinkers(stack)
      event.add([Text.gray('Mining level ' + t[0] + (t[1] ? ' (' + t[1] + ')' : ''))])
      return
    }
    var tagged = 0
    for (var i = 0; i < MLC_ITEM_TAGS.length; i++) {
      if (mlcIs(stack, MLC_ITEM_TAGS[i][1])) { tagged = MLC_ITEM_TAGS[i][0]; break }
    }
    var reinforced = mlcReinforced(stack)
    if (tagged || reinforced) {
      var lvl = Math.max(tagged, reinforced)
      event.add([Text.gray('Mining level ' + lvl + (reinforced > tagged ? ' (reinforced)' : '') + ' (ores in Tier 3/4/5-6/7 dimensions need 4/5/6/7)')])
      return
    }
    var need = mlcBlockLevels()[String(stack.getItemHolder().getRegisteredName())]
    if (need) event.add([Text.red('Needs a mining level ' + need + ' tool')])
  } catch (e) {
    if (!MLC_WARNED) {
      MLC_WARNED = true
      console.error('[packtweaks] mining level tooltip failed and will keep being skipped silently: ' + e)
    }
  }
})
