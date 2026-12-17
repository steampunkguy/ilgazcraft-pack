// Unified mana (2026-12-05). One caster mana bar for the whole pack: the Iron's Spellbooks bar is the hub.
// - Ars Nouveau (+ addons) spends it: Ars 'n' Spells, mana_unification_mode = iss_primary (its default).
//   Ars research still counts: every glyph you know and every spellbook tier adds Ars's own per-glyph /
//   per-tier max mana and regen (Ars server config) ON TOP of the Iron's bar. Ars 'n' Spells alone only
//   lifts the Iron's max up to the Ars max (a ceiling, not a bonus) and carries no glyph regen at all.
// - Iron's addons (Twilight/Cataclysm/Alex's Caves spellbooks, Artifice, Jewelry, Aces) use it natively.
// - Mahoutsukai keeps its own bar on screen as a mirror of the hub: same fill level, and whatever share of
//   it a Mahoutsukai spell spends is taken from the hub.
// - Botania mana (items in your inventory), Goety soul energy and Neo Vitae LP are joined to the hub with a
//   lossy exchange: below half a bar the hub draws from them; when the hub is full its overflow tops them up
//   at half the rate. Each only joins once you use that mod (Botania mana item, Goety totem/arca, some LP).
//   Round trips always lose, so there is no free loop.
// Only var here (fixed 2026-12-06). In this Rhino, a const inside a block can throw "redeclaration of
// var" when it runs, and a const set twice in one call keeps its first value (the pool loops below
// could get stuck on the first pool).

var UM_CHECK_TICKS = 5
var UM_PROGRESSION_TICKS = 40
var UM_DRAW_BELOW = 0.5        // hub draws from other pools below this fill level
var UM_FILL_ABOVE = 0.99       // hub feeds other pools above this fill level
var UM_DRAW_PER_SECOND = 5     // hub mana per second drawn, all pools together
var UM_FILL_PER_SECOND = 1     // hub mana per second given away, all pools together
// Units of each pool per 1 hub mana. Drawing costs DRAW units; filling gives FILL units (half).
var UM_RATES = {
  botania: { draw: 200, fill: 100 },  // a full mana tablet (500k) is ~2500 hub mana
  goety: { draw: 2, fill: 1 },
  neovitae: { draw: 50, fill: 25 }
}
var UM_LP_FILL_CAP = 25000     // overflow never fills an LP network past this; real Blood work does the rest
var UM_LAST_KEY = 'packtweaks_mahou_last'
var UM_GLYPH_MAX_ID = 'packtweaks:ars_research_max_mana'
var UM_GLYPH_REGEN_ID = 'packtweaks:ars_research_mana_regen'

var UM_MagicData = Java.loadClass('io.redspace.ironsspellbooks.api.magic.MagicData')
var UM_AttributeRegistry = Java.loadClass('io.redspace.ironsspellbooks.api.registry.AttributeRegistry')
var UM_SyncManaPacket = Java.loadClass('io.redspace.ironsspellbooks.network.SyncManaPacket')
var UM_PacketDistributor = Java.loadClass('net.neoforged.neoforge.network.PacketDistributor')
var UM_ItemStackU = Java.loadClass('net.minecraft.world.item.ItemStack')
var UM_AttributeModifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
var UM_Operation = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
var UM_ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
var UM_MahouUtils = Platform.isLoaded('mahoutsukai') ? Java.loadClass('stepsword.mahoutsukai.util.Utils') : null
var UM_ManaItemHandlerU = Platform.isLoaded('botania') ? Java.loadClass('velrondevs.botania.api.mana.ManaItemHandler') : null
var UM_SEHelper = Platform.isLoaded('goety') ? Java.loadClass('com.Polarice3.Goety.utils.SEHelper') : null
var UM_AnimaHelper = Platform.isLoaded('neovitae') ? Java.loadClass('com.breakinblocks.neovitae.util.helper.AnimaHelper') : null
var UM_AnimaTicket = Platform.isLoaded('neovitae') ? Java.loadClass('com.breakinblocks.neovitae.api.soul.AnimaTicket') : null
var UM_ArsCaps = Platform.isLoaded('ars_nouveau') ? Java.loadClass('com.hollingsworth.arsnouveau.setup.registry.CapabilityRegistry') : null
var UM_ArsConfig = Platform.isLoaded('ars_nouveau') ? Java.loadClass('com.hollingsworth.arsnouveau.setup.config.ServerConfig') : null
var UM_RegenBridge = Platform.isLoaded('ars_n_spells') ? Java.loadClass('com.otectus.arsnspells.bridge.ManaRegenBridge') : null

var UM_failed = {}
function UM_failOnce(key, e) {
  if (UM_failed[key]) return
  UM_failed[key] = true
  console.error(`[packtweaks] unified mana: ${key} failed, now skipped: ${e}`)
}

function UM_syncIrons(player, data) {
  UM_PacketDistributor.sendToPlayer(player, new UM_SyncManaPacket(data))
}

// Sets (or clears, at 0) an additive modifier, only touching it when the amount changed.
function UM_setModifier(player, holder, id, amount) {
  var inst = player.getAttribute(holder)
  if (!inst) return
  var rl = UM_ResourceLocation.parse(id)
  var old = inst.getModifier(rl)
  if (old && Math.abs(old.amount() - amount) < 1e-6) return
  if (old) inst.removeModifier(rl)
  if (amount !== 0) inst.addTransientModifier(new UM_AttributeModifier(rl, amount, UM_Operation.ADD_VALUE))
}

// Ars research: glyphs known and spellbook tier, at Ars's own configured rates.
function UM_arsResearch(player) {
  var cap = UM_ArsCaps.getMana(player)
  if (!cap) return
  var glyphs = cap.getGlyphBonus()
  var tier = cap.getBookTier()
  var maxBonus = glyphs * UM_ArsConfig.GLYPH_MAX_BONUS.get() + tier * UM_ArsConfig.TIER_MAX_BONUS.get()
  var arsRegen = glyphs * UM_ArsConfig.GLYPH_REGEN_BONUS.get() + tier * UM_ArsConfig.TIER_REGEN_BONUS.get()
  UM_setModifier(player, UM_AttributeRegistry.MAX_MANA, UM_GLYPH_MAX_ID, maxBonus)
  // Ars regen and Iron's regen use different units; Ars 'n' Spells' own converter (after the max changed).
  var ironRegen = UM_RegenBridge && arsRegen > 0 ? UM_RegenBridge.convertArsToIrons(arsRegen, player) : 0
  UM_setModifier(player, UM_AttributeRegistry.MANA_REGEN, UM_GLYPH_REGEN_ID, ironRegen)
}

function UM_mahouBridge(player, data, ironMax) {
  var m = UM_MahouUtils.getPlayerMahou(player)
  if (!m) return false
  var mMax = m.getMaxMana()
  if (mMax <= 0) return false
  var pd = player.persistentData
  var ironMana = data.getMana()
  var changed = false
  if (pd.contains(UM_LAST_KEY)) {
    var spent = pd.getInt(UM_LAST_KEY) - m.getStoredMana()
    if (spent > 0) {
      ironMana = Math.max(0, ironMana - spent / mMax * ironMax)
      data.setMana(ironMana)
      changed = true
    }
  }
  var mirror = Math.max(0, Math.min(mMax, Math.floor(ironMana / ironMax * mMax)))
  if (mirror !== m.getStoredMana()) {
    m.setStoredMana(mirror)
    m.setManaFull(mirror >= mMax)
    UM_MahouUtils.updateMahou(player)
  }
  pd.putInt(UM_LAST_KEY, mirror)
  return changed
}

// Each pool: take(player, units) -> units actually taken; give(player, units) -> units actually given.
var UM_POOLS = []
if (UM_ManaItemHandlerU) UM_POOLS.push({
  key: 'botania',
  take: (p, n) => UM_ManaItemHandlerU.instance().requestMana(UM_ItemStackU.EMPTY, p, n, true),
  give: (p, n) => UM_ManaItemHandlerU.instance().dispatchMana(UM_ItemStackU.EMPTY, p, n, true)
})
if (UM_SEHelper) UM_POOLS.push({
  key: 'goety',
  take: (p, n) => {
    if (!UM_SEHelper.getSoulsContainer(p)) return 0
    var got = Math.min(n, UM_SEHelper.getSoulAmountInt(p))
    if (got > 0) UM_SEHelper.decreaseSoulsNoDiscount(p, got)
    return got
  },
  give: (p, n) => {
    if (!UM_SEHelper.getSoulsContainer(p)) return 0
    var before = UM_SEHelper.getSoulAmountInt(p)
    UM_SEHelper.increaseSouls(p, n)
    return Math.max(0, UM_SEHelper.getSoulAmountInt(p) - before)
  }
})
// getAnima has UUID, Player, Binding and String overloads, and Rhino can't pick one for a ServerPlayer
// (2026-12-17 live log: 'is ambiguous', so the pool was skipped): name the Player one.
if (UM_AnimaHelper && UM_AnimaTicket) UM_POOLS.push({
  key: 'neovitae',
  take: (p, n) => {
    var a = UM_AnimaHelper['getAnima(net.minecraft.world.entity.player.Player)'](p)
    if (!a) return 0
    var got = Math.min(n, a.getCurrentEV())
    return got > 0 ? a.syphon(UM_AnimaTicket.create(got)) : 0
  },
  give: (p, n) => {
    var a = UM_AnimaHelper['getAnima(net.minecraft.world.entity.player.Player)'](p)
    if (!a || a.getCurrentEV() <= 0) return 0 // only once you've started with blood magic
    return a.add(UM_AnimaTicket.create(n), UM_LP_FILL_CAP)
  }
})

// Below half: pull from pools in order until the per-check budget is used. Full: push overflow out.
function UM_exchange(player, data, ironMax) {
  var mana = data.getMana()
  var fill = mana / ironMax
  if (fill < UM_DRAW_BELOW) {
    var budget = Math.min(UM_DRAW_PER_SECOND * UM_CHECK_TICKS / 20, ironMax * UM_DRAW_BELOW - mana)
    var gained = 0
    for (var i = 0; i < UM_POOLS.length; i++) {
      var pool = UM_POOLS[i]
      if (budget <= 0) break
      if (UM_failed[pool.key]) continue
      try {
        var rate = UM_RATES[pool.key].draw
        var got = pool.take(player, Math.ceil(budget * rate))
        if (got > 0) { gained += got / rate; budget -= got / rate }
      } catch (e) { UM_failOnce(pool.key, e) }
    }
    if (gained <= 0) return false
    data.setMana(Math.min(ironMax, mana + gained))
    return true
  }
  if (fill >= UM_FILL_ABOVE) {
    var budget = UM_FILL_PER_SECOND * UM_CHECK_TICKS / 20
    var spent = 0
    for (var i = 0; i < UM_POOLS.length; i++) {
      var pool = UM_POOLS[i]
      if (budget <= 0) break
      if (UM_failed[pool.key]) continue
      try {
        var rate = UM_RATES[pool.key].fill
        var units = Math.floor(budget * rate)
        if (units <= 0) continue
        var given = pool.give(player, units)
        if (given > 0) { spent += given / rate; budget -= given / rate }
      } catch (e) { UM_failOnce(pool.key, e) }
    }
    if (spent <= 0) return false
    data.setMana(Math.max(0, mana - spent))
    return true
  }
  return false
}

PlayerEvents.tick(event => {
  var player = event.player
  if (UM_now(player) % UM_CHECK_TICKS !== 0) return
  if (UM_ArsCaps && !UM_failed.ars && UM_now(player) % UM_PROGRESSION_TICKS === 0) {
    try { UM_arsResearch(player) } catch (e) { UM_failOnce('ars', e) }
  }
  var data, ironMax
  try {
    data = UM_MagicData.getPlayerMagicData(player)
    ironMax = player.getAttributeValue(UM_AttributeRegistry.MAX_MANA)
  } catch (e) { UM_failOnce('Iron\'s mana', e); return }
  if (!data || !(ironMax > 0)) return
  var changed = false
  if (UM_MahouUtils && !UM_failed.mahoutsukai) {
    try { changed = UM_mahouBridge(player, data, ironMax) || changed } catch (e) { UM_failOnce('mahoutsukai', e) }
  }
  if (UM_POOLS.length) changed = UM_exchange(player, data, ironMax) || changed
  if (changed) {
    try { UM_syncIrons(player, data) } catch (e) { UM_failOnce('sync', e) }
  }
})

// Game time for tick-spaced checks: scripts have no player.age (it is undefined, so "age % n !== 0" skipped every
// tick and this handler never ran; found by the bots 2026-12-16). KubeJS names first, vanilla as fallback.
function UM_now(p) {
  var l = null
  try { l = p.getLevel() } catch (e) {}
  if (!l) { try { l = p.level() } catch (e) {} }
  if (!l) return 0
  try { if (typeof l.getTime === 'function') return Number(l.getTime()) } catch (e) {}
  try { return Number(l.getGameTime()) } catch (e) {}
  return 0
}
