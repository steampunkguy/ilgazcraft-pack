// Cyclic heart container: no free food (2026-12-20, user: "stop cyclic heart containers getting infinite saturation
// when you right click").
// Cyclic 1.14.2's HeartItem.use() always feeds the player (1 food, 4.0 saturation) first, and only then checks
// max health < the "maximum" config. Only below that does it add a heart, set a cooldown and use the item up. So at
// the cap the heart is never consumed and right-clicking gives food forever.
// The check compares raw health points (20 = 10 hearts) against a setting described as "hearts", so the pack's
// maximum = 20 meant the heart never worked for anyone. config/cyclic-common.toml now says 40, which is the 20-heart
// cap that was meant.
// Here: right-clicking a heart at or over the cap is cancelled, with a message, so it never feeds without being used.
var CHF_HeartItem = Java.loadClass('com.lothrazar.cyclic.item.food.HeartItem')
var CHF_Attributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
var CHF_Component = Java.loadClass('net.minecraft.network.chat.Component')

NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem', function (event) {
  try {
    var stack = event.getItemStack()
    if (!(stack.getItem() instanceof CHF_HeartItem)) return
    var p = event.getEntity()
    var cap = Number(CHF_HeartItem.MAX.get())
    if (Number(p.getAttribute(CHF_Attributes.MAX_HEALTH).getValue()) < cap) return
    if (!event.getLevel().isClientSide()) {
      p.displayClientMessage(CHF_Component.literal('§cYou already have the most hearts a Heart Container can give (' +
        Math.round(cap / 2) + ').'), true)
    }
    event.setCanceled(true)
  } catch (e) { console.warn('cyclic_heart_fix: ' + e) }
})
