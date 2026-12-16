// Gear stats dump (2026-12-08), for pack_tools/gear_balance.py.
// The first time a world loads after this file is added, writes every item with durability, armour or attack
// stats to kubejs/exported/gear_stats.json: its class, durability, the attribute modifiers it starts with (before
// this pack's own rebalance), armour material and type, and tool tier. Delete the json to dump again.
// Runs once; each item is wrapped in try so one odd item can't stop the dump.

var GSD_REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ITEM

var GSD_OUT = 'kubejs/exported/gear_stats.json'

// KubeJS hides getClass() (the second run failed on every item), so the kind comes from instanceof checks
var GSD_KINDS = []
;['ArmorItem', 'SwordItem', 'PickaxeItem', 'AxeItem', 'ShovelItem', 'HoeItem', 'DiggerItem', 'TieredItem', 'BowItem',
  'CrossbowItem', 'ShieldItem', 'TridentItem', 'MaceItem'].forEach(function (n) {
  try { GSD_KINDS.push([n, Java.loadClass('net.minecraft.world.item.' + n)]) } catch (e) {}
})
function gsdKind(item) {
  for (var i = 0; i < GSD_KINDS.length; i++) if (item instanceof GSD_KINDS[i][1]) return GSD_KINDS[i][0]
  return 'other'
}

function gsdModifiers(mods) {
  var out = []
  var list = mods.modifiers()
  for (var i = 0; i < list.size(); i++) {
    var e = list.get(i)
    var m = e.modifier()
    out.push({ attr: String(e.attribute().getRegisteredName()), amount: Number(m.amount()),
      op: String(m.operation().name()), slot: String(e.slot().name()) })
  }
  return out
}

// Every registered item id, rewritten on each world load: the quest scripts (pack_tools) leave out anything not in
// it, since some mods ship models and lang keys for items they no longer register (Industrial Foregoing 1.21's black
// hole units).
ServerEvents.loaded(function (event) {
  var ids = []
  var it = GSD_REG.keySet().iterator()
  while (it.hasNext()) ids.push(String(it.next().toString()))
  JsonIO.write('kubejs/exported/item_ids.json', { count: ids.length, ids: ids })
})

ServerEvents.loaded(function (event) {
  var have = null
  try { have = JsonIO.read(GSD_OUT) } catch (e0) {}
  if (have != null && have.count > 0) return   // an empty dump (all failed) runs again
  var items = {}
  var n = 0, failed = 0
  var it = GSD_REG.keySet().iterator()
  while (it.hasNext()) {
    var key = it.next()
    var id = String(key.toString())
    try {
      // Item.of (KubeJS) instead of new ItemStack(item): the first run failed on every item (2026-12-08)
      var stack = Item.of(id)
      var item = stack.getItem()
      var rec = { cls: gsdKind(item), dur: Number(stack.getMaxDamage()) }
      var mods = []
      try { mods = gsdModifiers(item.getDefaultAttributeModifiers(stack)) } catch (e1) {
        try { mods = gsdModifiers(item.getDefaultAttributeModifiers()) } catch (e2) {}
      }
      rec.mods = mods
      var gear = rec.dur > 0
      for (var k = 0; k < mods.length; k++) {
        var a = mods[k].attr
        if (a.indexOf('armor') >= 0 || a.indexOf('attack_damage') >= 0) gear = true
      }
      try {
        rec.armor_type = String(item.getType().getName())
        rec.defense = Number(item.getDefense())
        rec.toughness = Number(item.getToughness())
        rec.material = String(item.getMaterial().getRegisteredName())
        gear = true
      } catch (e3) {}
      try {
        var tier = item.getTier()
        rec.tier = { incorrect: String(tier.getIncorrectBlocksForDrops().location()), speed: Number(tier.getSpeed()),
          dmg_bonus: Number(tier.getAttackDamageBonus()), uses: Number(tier.getUses()),
          ench: Number(tier.getEnchantmentValue()) }
        gear = true
      } catch (e4) {}
      if (!gear) continue
      var tags = []
      try {
        var ts = item.builtInRegistryHolder().tags().toList()
        for (var t = 0; t < ts.size(); t++) {
          var tl = String(ts.get(t).location())
          if (/tool|sword|axe|pickaxe|shovel|hoe|armor|helmet|chestplate|leggings|boots|weapon|shield|bow|enchantable/.test(tl)) tags.push(tl)
        }
      } catch (e5) {}
      rec.tags = tags
      items[id] = rec
      n++
    } catch (e) {
      failed++
      if (failed <= 5) console.warn('[gear_stats_dump] ' + id + ': ' + e)
    }
  }
  JsonIO.write(GSD_OUT, { count: n, failed: failed, items: items })
  console.info('[gear_stats_dump] wrote ' + n + ' items (' + failed + ' failed) to ' + GSD_OUT)
})

// Weapon damage from item components (2026-12-16). Since 1.20.5 tools keep their attack damage and speed in the
// stack's minecraft:attribute_modifiers component, which getDefaultAttributeModifiers() above doesn't see, so the
// gear sweep had no tool damage (NamelessIllega1: the sculkium axe hits ~40, its sword 9). Rewritten on every world
// load to kubejs/exported/weapon_components.json: id, class and the component's modifiers, for every item that has any.
var GSD_ATTR_MODS = Java.loadClass('net.minecraft.core.component.DataComponents').ATTRIBUTE_MODIFIERS
ServerEvents.loaded(function (event) {
  var items = {}
  var n = 0, failed = 0
  var it = GSD_REG.keySet().iterator()
  while (it.hasNext()) {
    var id = String(it.next().toString())
    try {
      var stack = Item.of(id)
      var comp = stack.get(GSD_ATTR_MODS)
      if (comp == null) continue
      var mods = gsdModifiers(comp)
      if (!mods.length) continue
      items[id] = { cls: gsdKind(stack.getItem()), dur: Number(stack.getMaxDamage()), mods: mods }
      n++
    } catch (e) {
      failed++
      if (failed <= 5) console.warn('[gear_stats_dump] components ' + id + ': ' + e)
    }
  }
  JsonIO.write('kubejs/exported/weapon_components.json', { count: n, failed: failed, items: items })
  console.info('[gear_stats_dump] wrote ' + n + ' component stat items (' + failed + ' failed)')
})
