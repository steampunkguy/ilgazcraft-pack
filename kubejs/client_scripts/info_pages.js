// Info pages (2026-12-08): rules of this pack that no recipe shows, as "Information" pages in EMI and JEI.
// Each page sits on the items it is about. Keep the wording in step with the Field Guide ("How progression works").

var IP_MACHINE_LEVELS = [
  [3, ['create:mechanical_drill']],
  [4, ['actuallyadditions:breaker', 'actuallyadditions:long_range_breaker', 'cyclic:breaker', 'cyclic:miner',
       'computercraft:turtle_normal', 'computercraft:turtle_advanced']],
  [5, ['excessive_utilities:ender_quarry', 'industrialforegoing:block_breaker', 'oritech:laser_arm_block']],
  [6, ['mekanism:digital_miner', 'hbm:machine_mining_laser', 'hbm:machine_excavator']],
  [7, ['quarryplus:quarry', 'quarryplus:mini_quarry', 'excessive_utilities:quantum_quarry']]
]

function ipAdd(event, ids, lines) {
  ids.forEach(function (id) {
    if (id.charAt(0) === '#' || Platform.isLoaded(id.split(':')[0])) event.add(id, lines)
  })
}

RecipeViewerEvents.addInformation('item', function (event) {
  // mining ladder
  for (var lv = 4; lv <= 7; lv++) {
    ipAdd(event, ['packtweaks:mining_reinforcement_' + lv], [
      'Mining levels go from 1 to 7. Levels 1-3 are vanilla (stone, iron, diamond). Levels 4-7 follow the tiers.',
      'Put a pickaxe-like tool of mining level ' + (lv - 1) + ' in an anvil with this kit to raise it to level ' + lv + '.',
      'Any tool that mines obsidian counts as level 3. Tinkers tools level up instead: a netherite-tier head gains a level at tool levels 6, 9 and 12.',
      'Ores in a Tier 3 / 4 / 5-6 / 7 dimension need level 4 / 5 / 6 / 7.'])
  }
  IP_MACHINE_LEVELS.forEach(function (row) {
    ipAdd(event, row[1], [
      'Mining level ' + row[0] + ' as a machine.',
      'It still breaks any block, but a block that needs a higher mining level drops nothing.',
      'Ores in a Tier 3 / 4 / 5-6 / 7 dimension need level 4 / 5 / 6 / 7.'])
  })

  // bosses
  ipAdd(event, ['lidgazcraft:boss_trophy'], [
    'Every boss drops its trophy when a player beats it (pets and arrows count). Twilight Forest bosses drop their own trophies instead.',
    'A team\'s first kill of each boss is announced to the server.',
    'Trophies go into the Mythic Gateway pearls: a Ferrous Wroughtnaut, Overgrown Colossus or Ignis trophy.'])
  ipAdd(event, ['packtweaks:mythic_sigil_1', 'packtweaks:mythic_sigil_2', 'packtweaks:mythic_sigil_3'], [
    'Mythic Gateways are endless boss waves, Tier 3, 5 and 7. Bosses come back stronger every wave, and another joins after waves 3, 6 and 10.',
    'Each wave pays coins and every 5th pays more. The team has 3 lives, and only players can hurt the bosses.',
    'Holding wave 10 gives that gateway\'s Mythic Sigil, which only counts for the Bragging Rights chapter.'])

  // planets
  ipAdd(event, ['#packtweaks:hazard_suit/heat'], [
    'Part of a heat suit. Moho burns anyone not wearing a full heat suit (all four pieces, any mix), unless they are in a sealed, breathable NTM base or ship.'])
  ipAdd(event, ['#packtweaks:hazard_suit/cold'], [
    'Part of a cold suit. Dres and Thatmo freeze anyone not wearing a full cold suit (all four pieces, any mix), unless they are in a sealed, breathable NTM base or ship.'])

  // ore processing
  ipAdd(event, ['mekanism:crystal_iron', 'mekanism:crystal_gold', 'mekanism:crystal_copper', 'mekanism:crystal_osmium',
                'mekanism:crystal_tin', 'mekanism:crystal_lead', 'mekanism:crystal_uranium', 'oritech:accelerator_controller'], [
    'Tier 7 ore line: collide two Mekanism crystals of the same metal in Oritech\'s particle accelerator for 3 gems or dusts.',
    'With Mekanism\'s 5x chain that is 7.5 ingots per ore, the best rate in the pack.'])
  ipAdd(event, ['oritech:centrifuge_block'], [
    'Clumps give one gem or dust each, with water, with acid or dry. Acid still gives mineral slurry on the side.'])
})
