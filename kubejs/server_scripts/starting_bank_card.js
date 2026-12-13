// Every player starts with a Lightman's Currency ATM (bank) card (user, 2026-12-13: "lets have people spawn with
// lightmans bankcard"). Given once per player on their first login after this script exists (players already in
// the world get it the next time they join); remembered in the player's persistent data, so dying or relogging never
// gives another.

var SBC_FLAG = 'packtweaks_start_bank_card'

PlayerEvents.loggedIn(function (event) {
  var player = event.player
  if (player.persistentData.getBoolean(SBC_FLAG)) return
  player.persistentData.putBoolean(SBC_FLAG, true)
  player.give(Item.of('lightmanscurrency:atm_card'))
})
