// Every player gets the pack's guide book (a Patchouli book, "Aftermath Field Manual", id lidgazcraft:guide) once
// (user, 2026-12-13: "make a Patchouli book or similar for the pack to explain the stuff in it"). Given on the first
// login after this script exists; remembered in the player's persistent data, so dying or relogging never gives another.
// Same pattern as starting_bank_card.js.
// The book's book.json ships in the Lidgazcraft jar (pack_tools/lidgazcraft/resources/data/lidgazcraft/patchouli_books/
// guide/book.json: Patchouli only reads book.json from mod jars, not datapacks); its pages are in
// kubejs/assets/lidgazcraft/patchouli_books/guide/en_us/. Until the jar with the book is built, the book isn't
// registered: then nothing is given and the flag isn't set, so the player gets it on a later login.

var SGB_FLAG = 'packtweaks_start_guide_book'
var SGB_BOOK = 'lidgazcraft:guide'
var SGB_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')

function sgbBookStack() {
  var id = SGB_RL.parse(SGB_BOOK)
  try {
    if (!Java.loadClass('vazkii.patchouli.common.book.BookRegistry').INSTANCE.books.containsKey(id)) return null
  } catch (e) { console.error('[packtweaks] guide book: could not check the Patchouli registry: ' + e) }
  try { return Java.loadClass('vazkii.patchouli.api.PatchouliAPI').get().getBookStack(id) } catch (e) {}
  return Item.of('patchouli:guide_book[patchouli:book="' + SGB_BOOK + '"]')
}

PlayerEvents.loggedIn(function (event) {
  var player = event.player
  if (player.persistentData.getBoolean(SGB_FLAG)) return
  var stack = sgbBookStack()
  if (!stack) return
  player.persistentData.putBoolean(SGB_FLAG, true)
  player.give(stack)
})
