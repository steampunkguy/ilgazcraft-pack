// Removed blocks (2026-12-16). Alex's Mobs' Transmutation Table learned every item put in it and then turned any
// stack into one of those for 3 levels, so one player feeding it a gate material let everyone make that material
// from cobblestone. Its recipe is off (kubejs/data/alexsmobs/recipe/transmutation_table.json) and it's hidden in
// JEI (client_scripts/removed_blocks.js); any table already made can't be opened or placed.
var RB_REMOVED = { 'alexsmobs:transmutation_table': true }

BlockEvents.rightClicked(function (event) {
  if (!RB_REMOVED[String(event.block.id)]) return
  var player = event.player
  if (player && !player.isCreative()) {
    player.setStatusMessage(Text.red('This block has been removed from the pack.'))
    event.cancel()
  }
})

BlockEvents.placed(function (event) {
  if (!RB_REMOVED[String(event.block.id)]) return
  var player = event.entity
  if (player && player.isPlayer() && !player.isCreative()) {
    player.setStatusMessage(Text.red('This block has been removed from the pack.'))
    event.cancel()
  }
})
