// No NTM airdrops (user, 2026-12-17). The supply and weapon flares for the flare gun call in a C-130 that drops a
// parachute crate. Their loot-pool entries are removed (kubejs/data/hbm/item_pool, chests/generic.json), but NTM's
// code still puts them in a few loot piles, so the plane and its crate are stopped from spawning as well.
EntityEvents.spawned('hbm:c130', function (event) { event.cancel() })
EntityEvents.spawned('hbm:parachute_crate', function (event) { event.cancel() })
