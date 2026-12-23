# Khartoum driving simulator: progress

Updated 2026-12-23. Run it with `npm install` and `npm run dev`, then open http://127.0.0.1:5173.

**Today:** you can walk out of Al-Noor Mosque, get into a Pajero and drive around Kafouri,
Kober and nearby Bahri with traffic, people, weather, day and night, and 25 vehicles. It is a
first complete version of one district, not the whole city and not a photoreal one.

## Stages

| Stage | State | What exists | What is missing |
| --- | --- | --- | --- |
| 1. Kafouri from the mosque | Playable | 3.2 × 2.5 km built from map data: 1,911 road pieces, 11,905 buildings, compound walls, trees, 112 named places, shops, street life | Individual facades are generated, not copied from photographs |
| 2. Mitsubishi Pajero 2006 | Playable | The most detailed vehicle: own body, cabin, centre display, seven seats, low range | Shape is an approximation from published dimensions |
| 3. Other 24 vehicles | Playable | Own size, face, lamps, sound, weight, engine, gears and grip for each | Many share a base body and a dashboard design; only the driver's door opens |
| 4. Traffic, people, taking and spawning vehicles | Playable | Mixed traffic with different tempers, pedestrians who react, garage and spawner | Drivers rarely overtake; no road accidents between them |
| 5. Police | Playable, fictional | Patrols, stops, fines, arguing, optional bribe dialogue, chases, five wanted levels, off switch | No roadblocks |
| 6. Wider Khartoum | **Not built** | The edge of the built area is closed and marked on the map | Khartoum, Omdurman, the rest of Bahri, the bridges |
| 7. Weather, sound, lighting | Partly done | Clear, haze, dust storm, rain with wet grip, night lamps, live mirrors, synthesised engines, horns, tyres, wind | No recorded voices, music or call to prayer |
| 8. Polish | Started | English and Arabic menus, touch controls, saving, four quality levels | Not yet run on a real graphics card or phone |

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
- **Vehicles:** size, weight, wheelbase and engine figures are typical published values; only the
  Pajero's were checked against a data sheet. Springs, damping, grip and drag are estimates.
  Not affiliated with any manufacturer; no logos are used.

## Tests

`node tests/play.mjs` plays the game in a browser with real key presses.
`node tests/physics.mjs` measures the vehicles on a flat pad.

| Group | Checks | Result |
| --- | --- | --- |
| start | Start by the mosque, walk, run, open the door, get in and out | Pass |
| drive | All 25 vehicles accelerate, brake and reverse; lamps, horn, gearbox, five cameras | Pass |
| traffic | The junction by the mosque runs for 110 s without locking up | Pass |
| steal | Taking an occupied car; knocking someone down | Pass |
| police | A patrol finds a waiting player (27–57 s in four runs); fine; off switch | Pass |
| world | 7,015 road points, walls, mosque precinct, closed edge, weather | Pass |
| menus | Every screen opens and goes back; spawner; garage; map route; Arabic | Pass |
| touch | Touch stick and buttons | Pass |
| webgpu | The daytime scene draws on WebGPU | Pass |

Screenshots were taken on the **WebGL2** fallback with software rendering. Night, bloom and
mirrors have not been looked at on WebGPU.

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

**Frame rate is unknown.** This environment has no graphics card. Scene cost at the busy junction:

| Quality | Draw calls | Triangles |
| --- | --- | --- |
| Low | about 240 | 0.9 million |
| Medium | 330–490 | 1.0–1.5 million |
| High | about 640 | 2.1 million |
| Ultra | about 690 | 2.3 million |

## Known problems

1. The Arabic text needs a native Sudanese speaker to check it.
2. About 190 of the map's 1,298 junctions cannot be reached by traffic from the mosque (small lanes
   and one-way ends that are not joined up in the data).
3. Trees and distant buildings look simple close up.
4. Large vehicles cut corners at tight junctions.
5. The lorries' side mirrors mostly show the vehicle's own body.

## Next

1. Play it on a real computer and phone; tune quality from measured frame rates.
2. Check more streets and buildings against photographs.
3. Check the Pajero's shape against photographs (Wikimedia was refusing requests on 2026-12-23).
4. Give the 17 newer vehicles their own dashboards and opening doors.
5. Extend the map: Kober and Bahri centre, then the bridges and Khartoum.
