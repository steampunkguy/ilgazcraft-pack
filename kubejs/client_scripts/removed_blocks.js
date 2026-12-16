// Removed blocks (2026-12-16), client half: hidden in JEI. See server_scripts/removed_blocks.js.
RecipeViewerEvents.removeEntries('item', function (event) {
  if (Platform.isLoaded('alexsmobs')) event.remove('alexsmobs:transmutation_table')
})
