# Khartoum driving simulator: progress

Updated 2026-12-23. Run it with `npm install` and `npm run dev`, then open http://127.0.0.1:5173.

**Today:** you can walk out of Al-Noor Mosque, get into a Pajero and drive around Kafouri,
Kober and nearby Bahri with traffic, people, weather, day and night, and 25 vehicles. It is a
first complete version of one district, not the whole city, and not yet photoreal.

## Stages

| Stage | State | What exists | What is missing |
| --- | --- | --- | --- |
| 1. Kafouri from the mosque | Playable | 3.2 × 2.5 km built from map data: 1,911 road pieces, 11,905 buildings, compound walls, trees, 112 named places, shops, street life | Individual facades are generated, not copied from photographs |
| 2. Mitsubishi Pajero 2006 | Playable | Detailed outside model with opening doors, own cabin, centre display, seven seats, low range | The cabin is still built in code and looks plainer than the outside |
| 3. Other 24 vehicles | Playable | Own size, lamps, sound, weight, engine, gears and grip for each; 23 have a detailed outside model | 14 use the closest free model, not the exact one (list below); many share a dashboard design; the Amjad, buses and tuk-tuks have no opening door |
| 4. Traffic, people, taking and spawning vehicles | Playable | Mixed traffic with different tempers, pedestrians who react, garage and spawner | Drivers rarely overtake; no road accidents between them |
| 5. Police | Playable, fictional | Patrols, stops, fines, arguing, optional bribe dialogue, chases, five wanted levels, off switch | No roadblocks |
| 6. Wider Khartoum | **Not built** | The edge of the built area is closed and marked on the map | Khartoum, Omdurman, the rest of Bahri, the bridges |
| 7. Weather, sound, lighting | Partly done | Photographed skies that follow the clock and weather, dust storm, rain with wet grip, night lamps, live mirrors, synthesised engines, horns, tyres, wind | No recorded voices, music or call to prayer |
| 8. Polish | Started | English and Arabic menus, landscape touch controls (arrows left, pedals right, drag to look), saving, four quality levels | Not yet run on a real graphics card or phone |

## What is real and what is not

Every place has a confidence class in `KHARTOUM_REFERENCE_DATABASE.json`, and the game's
About page says the same to players.

- **From map data (Microsoft, OpenStreetMap, height data):** street layout and names, building
  footprints and positions, the river, place names.
- **Mosque:** the plan and position come from map data. Minaret positions, dome heights, windows,
  canopies, stripes and colours were measured from the builder's own photographs and compared
  with them from the same camera position, by day and night. The north-west side is assumed to
  mirror the south-east side, because no photograph shows it.
- **Estimated:** building heights where data has none, wall colours, trees, road surface.
- **Made up:** shop interiors and generic shop signs, number plates, potholes, tea stalls, the
  look of smaller mosques, all police behaviour. Police, military and embassy sites from the
  map data were left out on purpose.
- **Vehicle models:** 23 outside models are other people's work under CC BY 4.0, credited in the game's
  About page (`src/vehicles/credits.ts`). These are stand-ins for a model that had no free licence, and the
  garage says so: Land Cruiser 200, Prado, second Corolla, Camry, Elantra, Rio, Coaster, Dyna, NPR, Hino,
  L200, Alto, Amjad, coach. Shapes were not compared with photographs of the real cars.
- **Plants, ground and sky:** textures and skies are Poly Haven scans (CC0). The leaf scans are of a jacaranda and
  an island tree, shaped and coloured to pass for neem and damas; they are not scans of those species.
- **Vehicles:** size, weight, wheelbase and engine figures are typical published values; only the
  Pajero's were checked against a data sheet. Springs, damping, grip and drag are estimates.
  Not affiliated with any manufacturer; no logos are used.

## Tests

`node tests/play.mjs` plays the game in a browser with real key presses.
`node tests/physics.mjs` measures the vehicles on a flat pad, `tests/handling.mjs` measures sand and
`tests/straight.mjs` checks that all 25 hold a straight line on asphalt and sand.
All groups below were run on the production build.

| Group | Checks | Result |
| --- | --- | --- |
| start | Start by the mosque, walk, run, open the door, get in and out | Pass |
| drive | All 25 vehicles accelerate, brake and reverse; lamps, horn, gearbox, five cameras | Pass |
| traffic | The junction by the mosque runs for 110 s without locking up | Pass |
| steal | Taking an occupied car; knocking someone down | Pass |
| police | A patrol finds a waiting player (27–57 s in four runs); fine; off switch | Pass |
| world | 7,015 road points, walls, mosque precinct, closed edge, weather | Pass |
| menus | Every screen opens and goes back; spawner; garage; map route; Arabic | Pass |
| touch | Arrows, pedals, camera drag, walking stick and buttons | Pass |
| phone | Landscape layout, turned phone, full screen, small screens | Pass |
| webgpu | The daytime scene draws on WebGPU | Pass |

Screenshots were taken on the **WebGL2** fallback with software rendering. One daytime picture was
read back from WebGPU and shows the same scene. Night, bloom and mirrors have not been looked at on WebGPU.

### Measured on the flat pad

| Vehicle | 0–60 km/h | Top speed | Braking distance (from) |
| --- | --- | --- | --- |
| Pajero | 5.7 s | 171 km/h | 52 m (100) |
| Hilux | 7.8 s | 140 km/h | 62 m (100) |
| Alto | 8.3 s | 123 km/h | 55 m (98) |
| Coaster | 16.0 s | 97 km/h | 39 m (78) |
| Isuzu NPR | 20.5 s | 84 km/h | 30 m (67) |
| Coach | 19.1 s | 93 km/h | 37 m (74) |
| Tuk-tuk | 28.8 s | 67 km/h | 19 m (54) |

The Pajero's 0–60 is probably quicker than the real diesel. It has not been tuned to a road test.

### Performance

**Frame rate is unknown.** This environment has no graphics card. Scene cost, shadows included:

| Quality | Parked by the mosque: draw calls / triangles | Driving: draw calls / triangles |
| --- | --- | --- |
| Low (phones) | 247 / 0.61 million | 183 / 0.41 million |
| Medium | 496 / 1.27 million | 387 / 0.76 million |
| High | 863 / 2.05 million | 863 / 1.95 million |
| Ultra | 1,359 / 2.66 million | 1,369 / 2.46 million |

The phone target is 150 calls and 0.3 million triangles, so **Low is still over it**. With the new models and
trees it started at 346 / 1.10 million. The savings came from drawing trees only where the camera looks, simple
shapes for car shadows, and lighter ground and distant buildings. The download is about 36 MB before compression.

## Known problems

1. The Arabic text needs a native Sudanese speaker to check it.
2. About 190 of the map's 1,298 junctions cannot be reached by traffic from the mosque (small lanes
   and one-way ends that are not joined up in the data).
3. Trees are flat leaf cards: good from the road, less so when you stand under one. Distant buildings are plain.
4. Large vehicles cut corners at tight junctions.
5. The lorries' side mirrors mostly show the vehicle's own body.
6. Buildings and car cabins are now the least realistic parts of the picture.

## Next

1. Play it on a real computer and phone; tune quality from measured frame rates.
2. Check more streets and buildings against photographs.
3. Check the vehicle shapes against photographs.
4. Better cabins, starting with the Pajero; own dashboards for the 17 newer vehicles.
5. Extend the map: Kober and Bahri centre, then the bridges and Khartoum.
