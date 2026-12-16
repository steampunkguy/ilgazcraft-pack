// Boss extras (2026-12-05), ideas from Linggango:
// - Death tips: when a boss kills you, chat gives a hint for that boss.
// - Boss credit: when a boss in tag packtweaks:bosses dies, every player within 64 blocks
//   gets stage beat_<boss id>, which lifts the minimum-fight-length limit
//   (startup_scripts/combat_rules.js) for them on later fights.
// - Announcements (2026-12-08): a team's first kill of each boss is told to the whole server, with a note when it is
//   the first kill on the server. Kept in the server's persistent data (keys bk|<team id>|<boss> and bk|server|<boss>).
//   Every boss also drops a trophy of itself (the Lidgazcraft mod, pack_tools/lidgazcraft).
// Only tips we're sure about are written; other bosses get the general tip.

var TIPS = {
  'minecraft:wither': 'Fight it in a tight, roofed space so it can\'t fly off. Smite weapons work well. Below half health it is immune to arrows.',
  'minecraft:ender_dragon': 'Destroy the End Crystals first: they heal it. Hit it when it lands on the portal.',
  'minecraft:warden': 'It is blind and follows sound and smell. Sneak, distract it with thrown items, or simply leave: it\'s not meant to be farmed early.',
  'twilightforest:naga': 'It charges in straight lines. Sidestep the charge, then hit it.',
  'twilightforest:lich': 'Hit its magic bolts back at it to break its shields. The copies are fakes.',
  'twilightforest:hydra': 'Hit the heads while their mouths are open. Keep moving: its fire breath and mortars punish standing still.',
  'aether:slider': 'Only a pickaxe hurts it properly. It is slow to turn: step aside when it slides at you.',
  'aether:sun_spirit': 'You can\'t hurt it directly. Hit its ice crystals back at it.',
  'mowziesmobs:ferrous_wroughtnaut': 'Its armour blocks hits from the front. Dodge the big swing, then hit its back while the axe is stuck.',
  'botania:doppleganger': 'Stay inside the beacon arena and step off the purple landmines. Kill its summons fast in the later phases.',
  'cataclysm:the_leviathan': 'It fights underwater. Bring Water Breathing and something to move fast in water (Depth Strider, Dolphin\'s Grace).'
}
var GENERAL_TIP = 'Bosses can\'t be rushed: until you have beaten one, it loses at most 1/30 of its health per second. Bring food, potions and teammates, and gear from your current tier.'

var TagKey = Java.loadClass('net.minecraft.tags.TagKey')
var Registries = Java.loadClass('net.minecraft.core.registries.Registries')
var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
var BOSS_TAG = TagKey.create(Registries.ENTITY_TYPE, ResourceLocation.parse('packtweaks:bosses'))
// Boss tag members by id (2026-12-16): read from the registry instead of calling is(tag), whose overloads
// (TagKey/ResourceLocation/...) KubeJS's Rhino can resolve to the ResourceLocation one and throw on every call.
var BE_BOSS_IDS = null
function beBossIds() {
  if (BE_BOSS_IDS != null && BE_BOSS_IDS.n > 0) return BE_BOSS_IDS.ids
  var reg = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
  var ids = {}, n = 0;
  [BOSS_TAG].forEach(function (tag) {
    var it = reg.getTagOrEmpty(tag).iterator()
    while (it.hasNext()) { ids[String(it.next().unwrapKey().get().location())] = true; n++ }
  });
  BE_BOSS_IDS = { ids: ids, n: n }
  return ids
}

// KubeJS replaces Entity.getType() with one that returns the id as text, so read the id either way.
var BE_ENTITY_REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries').ENTITY_TYPE
var BE_RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
function beEntityId(e) {
  var t = e.getType()
  try { return String(t.builtInRegistryHolder().key().location()) } catch (x) { return String(t) }
}
function beEntityType(e) {
  return BE_ENTITY_REG.get(BE_RL.parse(beEntityId(e)))
}

function typeId(entity) {
  return beEntityId(entity)
}
function isBoss(entity) {
  return !!entity && beBossIds()[beEntityId(entity)] === true
}

EntityEvents.death(function (event) {
  try { beOnDeath(event) } catch (e) { console.error('[packtweaks] boss extras: ' + e) }
})

function beOnDeath(event) {
  var entity = event.entity
  var source = event.source

  // death tips
  if (entity.isPlayer()) {
    var killer = null
    try { killer = source.actual } catch (x) {} // KubeJS name for DamageSource.getEntity()
    if (!killer) return
    if (!isBoss(killer)) return
    var id = typeId(killer)
    entity.tell(Text.gold('☠ ' + killer.getDisplayName().getString() + ': ').append(Text.white(TIPS[id] || GENERAL_TIP)))
    return
  }

  // boss credit
  if (!isBoss(entity)) return
  try { beAnnounce(entity, source) } catch (x) { console.error('[packtweaks] boss announcement: ' + x) }
  var stage = 'beat_' + typeId(entity).replace(/[^a-z0-9_]/g, '_')
  // KubeJS (2101.7.2) hides Entity.level() and Level.players() from scripts and renames
  // Entity.distanceTo(Entity) to distanceToEntity, so these are its script names (fixed 2026-12-06:
  // the vanilla names threw, and nobody ever got boss credit).
  entity.getLevel().getPlayers().forEach(function (p) {
    if (beDistance(p, entity) <= 64 && !p.stages.has(stage)) {
      p.stages.add(stage)
      p.tell(Text.green('You beat ' + entity.getDisplayName().getString() + '! Future fights against it are no longer slowed down.'))
    }
  })
}

// distanceToEntity fails for some modded bosses (Ice and Fire dragons, mutants: "Cannot find function
// distanceToEntity", practice run 2026-12-16), so nobody got boss credit for them; fall back to coordinates.
function beDistance(p, entity) {
  try { return p.distanceToEntity(entity) } catch (x) {}
  var dx = p.getX() - entity.getX(), dy = p.getY() - entity.getY(), dz = p.getZ() - entity.getZ()
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

var BE_FTBTeams = null
try { BE_FTBTeams = Java.loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI') } catch (e) {
  console.error('[packtweaks] boss announcements: FTB Teams not found, teams read as single players: ' + e)
}

function beTeam(player) {
  try {
    var t = BE_FTBTeams.api().getManager().getTeamForPlayer(player)
    if (t.isPresent()) return { id: String(t.get().getId()), name: String(t.get().getName().getString()) }
  } catch (x) {}
  var id = ''
  try { id = String(player.getStringUuid()) } catch (y) { id = String(player.getUUID()) }  // KubeJS renames the vanilla names
  return { id: id, name: String(player.getDisplayName().getString()) }
}

function beAnnounce(entity, source) {
  var killer = null
  try { killer = source.actual } catch (x) {}
  if (!killer || !killer.isPlayer()) return
  var server = entity.getServer()
  var pd = server.persistentData
  var boss = typeId(entity)
  var team = beTeam(killer)
  var teamKey = 'bk|' + team.id + '|' + boss
  if (pd.getBoolean(teamKey)) return
  pd.putBoolean(teamKey, true)
  var serverKey = 'bk|server|' + boss
  var first = !pd.getBoolean(serverKey)
  if (first) pd.putBoolean(serverKey, true)
  var who = String(killer.getDisplayName().getString())
  var line = Text.gold('⚔ ' + (team.name === who ? who : who + ' (' + team.name + ')') + ' defeated ')
    .append(Text.yellow(String(entity.getDisplayName().getString())))
    .append(Text.gold(first ? ', the first on the server!' : ' for the first time.'))
  server.tell(line)
}
