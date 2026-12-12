// Unified radiation (2026-12-06), client half: hides the Geiger counters and dosimeters that NR's replace
// (see server_scripts/unified_radiation.js). Their crafts into NR's still show on NR's items.
const UR_HIDDEN = [
  'hbm:geiger_counter',
  'hbm:geiger',
  'hbm:dosimeter',
  'mekanism:geiger_counter',
  'mekanism:dosimeter',
  'wariumce:geiger_counter'
]

RecipeViewerEvents.removeEntries('item', event => {
  UR_HIDDEN.forEach(id => {
    if (Platform.isLoaded(id.split(':')[0])) event.remove(id)
  })
})
