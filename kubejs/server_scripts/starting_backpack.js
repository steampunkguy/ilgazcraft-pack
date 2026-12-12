// Every player starts with an iron backpack (user, 2026-12-12: "make players spawn with an iron backpack").
// Given once per player on their first login after this script exists (players already in the world get it the
// next time they join); remembered in the player's persistent data, so dying or relogging never gives another.

var SB_FLAG = 'packtweaks_start_backpack'

PlayerEvents.loggedIn(function (event) {
  var player = event.player
  if (player.persistentData.getBoolean(SB_FLAG)) return
  player.persistentData.putBoolean(SB_FLAG, true)
  player.give(Item.of('sophisticatedbackpacks:iron_backpack'))
})
