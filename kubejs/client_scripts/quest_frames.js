// Brass quest frames (2026-12-07, moved here 2026-12-08). The frames live in kubejs/assets/packtweaks/textures/quest_shapes/.
// Placed straight in kubejs/assets/ftbquests/ they never showed: that folder loads below the mods, so FTB Quests' own
// shapes won. This copies them into KubeJS's "Last" pack, which loads above every mod and resource pack.
var QF_SHAPES = ['circle', 'diamond', 'gear', 'hexagon', 'octagon', 'pentagon', 'rsquare', 'square']

ClientEvents.generateAssets('last', function (event) {
  QF_SHAPES.forEach(function (shape) {
    ['background', 'outline'].forEach(function (part) {
      var tex = event.loadTexture('packtweaks:quest_shapes/' + shape + '/' + part)
      event.texture('ftbquests:shapes/' + shape + '/' + part, tex)
    })
  })
})
