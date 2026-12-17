// Tooltip for Tinkers tool levelling (server_scripts/tinkers_leveling.js): level, XP to the next level,
// the tier cap when the tool has hit it, and level-up rewards still waiting to be picked with /tinkerlevel.
// Shown once the item has earned its first XP; the numbers come from the item's Tinkers persistent data.

var TKLC_ToolStack = Java.loadClass('slimeknights.tconstruct.library.tools.nbt.ToolStack')
var TKLC_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
// A tag check, not stack.getItem() instanceof IModifiable: handing an item to the script engine makes it build a
// table of every method of that item's class, and tooltips run for every item EMI shows (2026-12-09 perf pass).
var TKLC_TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var TKLC_MODIFIABLE = TKLC_TagKey.create(Java.loadClass('net.minecraft.core.registries.Registries').ITEM, TKLC_RL.parse('tconstruct:modifiable'))
var TKLC_KEY_LEVEL = TKLC_RL.parse('packtweaks:tl_level')
var TKLC_KEY_XP = TKLC_RL.parse('packtweaks:tl_xp')
var TKLC_KEY_PICKS = TKLC_RL.parse('packtweaks:tl_picks')
var TKLC_MAX_LEVEL = 1000000   // no level cap since 2026-12-17
var TKLC_WARNED = false

function tklcNeed(level) {
  return 100 * (level + 1) * (level + 1)
}

// Same bands as the server script; -1 when the stages can't be read (then no cap note is shown).
function tklcCap() {
  return -1   // no tier cap since 2026-12-17
  try {
    var stages = Client.player.stages
    if (stages.has('tier_7')) return 12
    if (stages.has('tier_5')) return 9
    if (stages.has('tier_4')) return 7
    if (stages.has('tier_2')) return 5
    return 3
  } catch (e) {
    return -1
  }
}

ItemEvents.modifyTooltips(function (event) {
  event.modifyAll(function (tooltip) {
    tooltip.dynamic('packtweaks_tinker_level')
  })
})

ItemEvents.dynamicTooltips('packtweaks_tinker_level', function (event) {
  try {
    var stack = event.item
    if (stack.isEmpty() || !stack['is(net.minecraft.tags.TagKey)'](TKLC_MODIFIABLE)) return
    var data = TKLC_ToolStack.from(stack).getPersistentData()
    if (!data.contains(TKLC_KEY_LEVEL) && !data.contains(TKLC_KEY_XP)) return
    var level = data.getInt(TKLC_KEY_LEVEL)
    var lines = []
    if (level >= TKLC_MAX_LEVEL) {
      lines.push(Text.gold('Tool level ' + level + ' (max)'))
    } else {
      var line = Text.gold('Tool level ' + level + ': ' + data.getInt(TKLC_KEY_XP) + ' / ' + tklcNeed(level) + ' XP')
      var cap = tklcCap()
      if (cap >= 0 && level >= cap) line.append(Text.red(' (tier cap ' + cap + ')'))
      lines.push(line)
    }
    var picks = data.getInt(TKLC_KEY_PICKS)
    if (picks > 0) {
      lines.push(Text.yellow(picks + ' level-up reward' + (picks > 1 ? 's' : '') + ' waiting: /tinkerlevel'))
    }
    event.add(lines)
  } catch (e) {
    if (!TKLC_WARNED) {
      TKLC_WARNED = true
      console.error('[packtweaks] Tinkers level tooltip failed and will keep being skipped silently: ' + e)
    }
  }
})
