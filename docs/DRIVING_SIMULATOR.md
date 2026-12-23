# Driving simulator: architecture and roadmap

Status: first playable version in [`driving-sim/`](../driving-sim/), covering Kafouri. What works, what is
estimated and what is missing is in [`driving-sim/PROGRESS.md`](../driving-sim/PROGRESS.md). The text below is the
original plan and the skill checks behind it, from 2026-12-23.
Skill routing and conflict rules are in [`CLAUDE.md`](../CLAUDE.md).

## Selected stack

| Area | Choice | Why |
| --- | --- | --- |
| Rendering | `three` **0.187.0**, `three/webgpu` + TSL | The version all graphics kits target. 0.188.0 came out on 2026-12-21; most kits also ran on it, but it is too new to start on |
| Fallback | `WebGPURenderer`'s automatic WebGL2 backend | One codebase. Every kit except snow drew on it |
| Physics | `jolt-physics` **1.1.2**, `wasm-compat` | The kit targets 1.0.0; a headless drive gave near-identical results on both (below) |
| Build | Vite 8, TypeScript 6, `@types/three` 0.187.0 | Matches the pack 1 scaffold's toolchain |
| Tests | `@playwright/test`, matched to the installed browser | Used by both QA skills |
| Input | Gamepad API, keyboard, touch; one action layer | Steering wheels appear as gamepads. Force feedback is not generally available in browsers |
| Audio | Web Audio with an `AudioWorklet` engine model | No installed skill ships engine sound |
| UI | HTML/CSS overlay; in-car dials as a canvas texture | Crisp, accessible, cheap |

Rejected: `WebGLRenderer` + `EffectComposer` (incompatible with every TSL kit), Rapier (would
mean rewriting the vehicle kit), `ngin` (its own docs rule out photoreal rendering), React
Three Fiber (no skill covers it).

## How it fits together

```
input actions -> fixed step (Jolt, 60 Hz) -> vehicle state -> interpolated pose
                                                 |-> audio (rpm, load, slip, speed)
                                                 |-> spray, skid marks, HUD
world clock + weather -> sky, sun, fog, wetness -> materials AND tyre grip
render: shadows -> mirrors -> scene pass (MRT) -> AO/SSR -> TRAA -> bloom -> ACES -> screen
```

- **Physics never reads render state.** Simulation runs in the fixed step and rendering
  interpolates, so it can be tested without a GPU.
- **One weather state** drives both the look and the grip, so a road that looks wet is wet.
- **One road spline** generates the mesh, collider, markings and surface type. The collider
  must sample the same surface as the mesh or wheels sink.

### Vehicle physics

Jolt handles suspension, slip, weight transfer and drivetrain. The kit is a good base but is
tuned as a forgiving 2-tonne 4WD. For realism, change in our copy:

| Kit default | Change to |
| --- | --- |
| `airGravity` 1.9 | 1.0 |
| `topSpeedDrag` 2.0 above 38 m/s | 0, with speed-squared drag, downforce and rolling resistance |
| `handbrakeDecel` 12 m/s² | 0; let the locked rear tyres do it |
| `angularDamping` 0.5 | near 0, then tune roll with springs and bars |
| One gear, flat 900 Nm torque | Real torque curve, gear ratios, manual and automatic shifting |
| Generic friction curves | Load-sensitive combined-slip tyre model |
| `suspFrequency` 1.0 Hz, `suspDamping` 0.95 | Values for the chosen car |

Jolt 1.1.2's typings expose what this needs: a tyre max-impulse callback, gear ratios, manual
transmission, slip readouts, limited-slip ratio and suspension force point. The kit advises
against adding a gearbox; we override that deliberately, so it needs its own tests. Whether
60 Hz is enough or the step should rise to 120 Hz is a milestone 1 measurement; several kit
constants are per step and would need retuning.

### Graphics

- **Car paint:** `MeshPhysicalNodeMaterial` with clearcoat and flake normal; separate glass,
  rubber, metal and lamp materials.
- **Light:** photographic sky baked to PMREM for ambient and reflections, one sun with
  cascaded shadows (`CSMShadowNode`) to about 120 m, then `far-shade` beyond.
  `ClusteredLighting` for night streets.
- **Post:** GTAO, SSR on wet roads, TRAA, light bloom, optional motion blur and depth of
  field. Each belongs to a quality tier.
- **World:** 256 m tiles streamed around the car. Rebase the origin before coordinates reach
  a few kilometres; the grass noise loses precision there.
- **Quality tiers:** High (WebGPU desktop), Medium (integrated GPU or WebGL2), Low (phone: no
  SSR, one cascade, reduced resolution).

Starting targets, to be replaced by measurements: 60 fps at 1080p on a mid-range desktop GPU,
30 fps on a recent phone, physics under 2 ms per step.

## What was tested

Throwaway harness outside the repo; software rendering, so **no performance result**.

| Check | WebGPU | WebGL2 |
| --- | --- | --- |
| `photo-sky`, `far-shade`, `card-grass`, `ocean-water`, `interior-mapping` | Ran, drew a frame | Ran, drew a frame |
| Glass, clustered lights, cascaded shadows, meshlet pipeline | Ran, drew a frame | Ran, drew a frame |
| AO + TRAA + bloom through `RenderPipeline` | Ran, drew a frame | Ran, drew a frame |
| `snow-weather`, as shipped | **Throws** | **Throws** |
| `snow-weather`, patched | Drew flakes | **Runs but draws nothing** |

Each kit ran alone in a small scene with placeholder textures. Not tested: all kits together,
real assets, SSR, light probes, towing, phones, or a real GPU.

Headless drive of the default `jolt-driving` car on flat asphalt:

| | Jolt 1.0.0 | Jolt 1.1.2 |
| --- | --- | --- |
| Speed after 6 s | 91.7 km/h | 90.9 km/h |
| Top speed | 102 km/h | 102 km/h |
| Stopping distance from top speed | 38.5 m | 38.5 m |

## Known defects and limits

1. **`snow-weather` is broken on its own target version.** `blizzard.tsl.js` passes a dispatch
   size to nodes built with `.compute(CAP)`, which three 0.187 rejects. In our copy, drop the
   second argument from both `renderer.compute(...)` calls and set `capacity` equal to `count`.
2. **Snow needs a separate WebGL2 version**, for example CPU-updated instances.
3. **`jolt-driving` ride height:** the car settled at 1.017 m against `restHeight: 0.94`, which
   `modelTransform` uses. Expect the body about 8 cm out until this is measured per car.
4. **Pack 1 scaffold:** its lockfile is out of step, so `npm ci` failed under npm 10. After
   `npm install` it built.
5. **Rain streaks and wheel spray are described, not shipped,** in `snow-weather`.
6. **No skill covers** road-spline networks, traffic, engine sound synthesis or a tyre model.
   These are our own work.
7. **Generated assets are off:** no Tripo, Gemini or ElevenLabs key is set.
8. **Sky photos:** `dl.polyhaven.org` is blocked by this cloud environment's network settings.
   Allow it before milestone 3, or supply CC0 sky photos another way.

## Roadmap

Each milestone ends playable, with tests and inspected screenshots.

1. **Drivable car.** Flat test pad, Jolt, realistic drivetrain and tyres, telemetry, chase
   camera, keyboard and gamepad. *Done when* 0-100, 100-0, skidpad grip and top speed are
   within 10% of the reference car and repeat exactly.
2. **Road and terrain.** Spline road, matching collider, streamed tiles, barriers, signs,
   verges. *Done when* a 5 km route drives with no collider gaps or visible seams.
3. **The look.** Hero car GLB, paint, glass, sky, shadows, post, quality tiers. *Done when*
   every scorecard category scores at least 2 and the average is at least 2.3.
4. **Day, night and weather.** Clock, headlamps, rain, wet grip, spray, snow on both backends.
5. **Audio.** Engine, tyres, wind, surface, cabin filtering, mix.
6. **Interface.** Cockpit dials, HUD, menus, settings, rebinding, touch controls, saves.
7. **Performance and release.** Real desktop and phone profiling, bot drives, production build.

## Decisions needed before milestone 1

- **Reference car:** the physics targets need one real car with published figures.
- **Setting:** mountain, coast or city decides which environment kits come first.
- **Home:** `driving-sim/` here, or a repository of its own. A separate one is cleaner, since
  jcode also loads project skills from `.claude/skills/`. To move, copy `.claude/skills/`,
  `skills-lock.json`, this file and `CLAUDE.md` without its `@AGENTS.md` line.

## Installed skills

50 skills, project scope, reviewed at these commits:

| Source | Licence | Commit | Skills |
| --- | --- | --- | --- |
| [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) | MIT | `def2d5b` | 10 (all) |
| [wolffe/three.js-skills](https://github.com/wolffe/three.js-skills) | MIT | `b4ad4ad` | 21 of 30 |
| [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | Apache-2.0 | `2edd54a` | 19 of 83 |

`npx skills check` reports upstream changes. Review before `npx skills update`, then rerun the
checks above.
