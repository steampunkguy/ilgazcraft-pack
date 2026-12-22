// Embers Blasting Core on tools breaks no blocks (2026-12-21, user: "grandmaster hammer blasting upgrade stop it from
// breaking blocks with the explotion"). On a tool the augment sets off a ToolExplosion around every block mined, which
// broke the blocks nearby (3-14 extra blocks a mine in testing). ToolExplosion fills its block list in its constructor
// and its explode() is empty, so ExplosionEvent$Detonate never fires for it: the list is cleared on $Start instead.
// Weapon and armour Blasting already keep blocks (Explosion.BlockInteraction.KEEP) and are untouched, as are TNT and
// creepers. KubeJS hides getClass(), so the type check is instanceof.
var EBN_FAILED = false
var EBN_ToolExplosion = null
try { EBN_ToolExplosion = Java.loadClass('com.rekindled.embers.augment.ToolExplosion') } catch (e) {}
if (EBN_ToolExplosion != null) {
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.level.ExplosionEvent$Start', function (event) {
      try {
        var ex = event.getExplosion()
        if (ex instanceof EBN_ToolExplosion) ex.clearToBlow()
      } catch (e) {
        if (!EBN_FAILED) { EBN_FAILED = true; console.error('[packtweaks] embers blasting guard error (now silent): ' + e) }
      }
    })
  } catch (e) {
    console.error('[packtweaks] embers blasting guard not registered: ' + e)
  }
}
