# Sun ratings for tree beds

`data/sun-ratings.json` gives each CB3 Forestry tree an estimated growing season light rating, shown as "Sun (Apr–Sep)" in the map's tree panel. Made 2026-12-06.

How it is worked out (`shade.js`):
- Building outlines and roof heights: Overture Maps buildings, release 2026-11-18.0 (mostly OpenStreetMap's import of NYC building footprints). `fetch_buildings.py` reads them for the LES; `prep_data.py` turns them, and `data/census.json`, into compact files.
- Each tree bed is sampled at four spots 0.9 m from the trunk, 0.4 m up. The building skyline is traced every 0.5 degrees out to 700 m, and the sun's position is checked every 5 minutes on the 15th of April to September.
- Tree crowns are ellipsoids sized from DBH by a rough generic formula, treated as solid.
- Ratings: S full sun (6+ h open sun a day), P part shade (3–6 h), D part shade, dappled (buildings leave 3+ h but canopy filters most), H full shade (under 3 h even without trees).

These are estimates from map data, not measurements. They can't see sidewalk sheds, scaffolding, awnings, new buildings or how dense a crown is.

To rebuild: run `fetch_buildings.py` and `prep_data.py`, then `SUN_DATA=<folder with buildings.json and trees.json> node rate_all.js 0 1 out.json` and wrap the result as in the current file.
