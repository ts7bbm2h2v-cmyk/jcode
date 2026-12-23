@AGENTS.md

# Driving simulator: skill routing

This repository is the jcode Rust project. It also hosts the skills and plan for a
browser-based, hyper-realistic driving simulator. Everything below applies **only to
driving-simulator work**; ignore it, and the game skills, for jcode work.

- Architecture, versions, known defects and roadmap: `docs/DRIVING_SIMULATOR.md`. Read it
  before the first simulator change of a session.
- Game code is in `driving-sim/`, never in the Rust crates. Its state, tests and known gaps are in
  `driving-sim/PROGRESS.md`: read it first and keep it true.
- Skills live in `.claude/skills/`, pinned by `skills-lock.json`. Do not edit them in place:
  copy a kit's `scripts/` into the game and patch the copy.

## Which skill to open

Open the matching skill without being asked. Name the ones you use in one line.

| Task | Open first | Then, as needed |
| --- | --- | --- |
| Large or multi-area game work | `threejs-game-director` (the only lead) | `threejs-director` for the order of rendering and world work |
| Vehicle, suspension, tyres, drivetrain, towing | `jolt-driving` | `physics-tuning` |
| Renderer, loop, resize, loading models | `threejs-scene-setup` | `threejs-gltf-loading` |
| Car body and any surface material | `tsl-materials` | `material-composition`, `paint`, `metal`, `glass`, `rust` |
| Sun, headlamps, street lights, shadows | `lighting` | `indirect-lighting`, `threejs-materials-lighting` |
| Sky, time of day | `photo-sky` | `lighting` |
| Rain, snow, wet roads, spray | `snow-weather` | `water`, `jolt-driving` (grip) |
| Roads, barriers, bridges, buildings | `engineered-environments` | `procedural-geometry`, `signage`, `megacity`, `interior-mapping` |
| Terrain, verges, distant shade | `far-shade` | `card-grass`, `procedural-gen` |
| Sea, lakes, puddle mirrors | `water` | `ocean-water` |
| "Make it look better", scoring visuals | `game-visuals` | `threejs-aaa-graphics-builder` (scorecard and budgets) |
| Smoke, sparks, impact effects | `threejs-aaa-vfx-builder` (design only) | `tsl-materials`, `shader-programming` |
| Dashboard, HUD, menus, touch UI | `threejs-game-ui-designer` | `game-ui-ux` |
| Keyboard, gamepad, wheel, touch input | `input-systems` | |
| Chase, cockpit and replay cameras | `camera-systems` | `game-feel` (keep it restrained) |
| Engine, tyre, wind audio | `audio-design` | `threejs-audio-generator` |
| Art assets and licences | `create-game-assets` | `threejs-image-generator`, `threejs-3d-generator` |
| Routes and pacing; saves; design docs | `level-design`; `save-systems`; `game-docs` | |
| Broken rendering, slow frames | `threejs-debug-profiler` | `performance-optimization` |
| Testing, screenshots, release | `threejs-qa-release` | `web-game-playtest` |
| Nothing above fits | `router` | |

`threejs-gameplay-systems` covers the design brief, core loop and test hooks.

## Rules that settle conflicts between skills

These override the skills.

1. **One lead.** `threejs-game-director` leads. `router` names `game-loop`, `prototype-fast`
   and other skills that are not installed: use the lead instead. The same goes for
   `threejs-director` routes to `ngin`, `character-kit`, `pipes`, `greenhouse` and
   `station-maglev`.
2. **Renderer.** `WebGPURenderer` from `three/webgpu`, TSL materials, `RenderPipeline` for
   post. Never `WebGLRenderer`, `EffectComposer`, `UnrealBloomPass`, `ShaderMaterial`,
   `onBeforeCompile` or GLSL strings. The `threejs-aaa-*` skills teach those: take their
   design, budgets and scoring, and write the code in TSL. Do not copy `vfx-kit`.
3. **Fallback.** The skills say "no WebGL fallback". We keep the renderer's automatic WebGL2
   backend. Test every visual feature on both backends.
4. **Physics.** Jolt, not Rapier, whatever `threejs-gameplay-systems` recommends.
5. **Versions.** Exact pins as in `docs/DRIVING_SIMULATOR.md`. Do not start from the
   `threejs-vite-game` scaffold's `WebGLRenderer` code or its three 0.184.
6. **Tone mapping.** ACES Filmic; `photo-sky` is only correct with it.
7. **Models.** "No model files" does not apply to the hero car: use a licensed GLB. Keep
   roads, props and buildings procedural.
8. **Realism over arcade.** `jolt-driving` defaults include arcade aids. Switch them off as
   the architecture doc lists. No hit-stop, boosts or exaggerated shake.
9. **Engine-specific examples.** Third-pack discipline skills use Godot or Unity code. Use
   the method, not the snippets.
10. **Paid services.** Tripo, Gemini and ElevenLabs cost money. Ask before the first
    generation; never put keys in code.

## Verification

- Playwright and Chromium are preinstalled in cloud sessions; do not run
  `playwright install`. Match `@playwright/test` to the preinstalled version.
- Plain headless Chromium has no WebGPU adapter, so screenshots show the **WebGL2 backend**.
  Label them that way.
- For WebGPU, launch with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader` and read
  back a render target. Drawing to the canvas destroyed the device in this environment.
- Software rendering says nothing about frame rate. Measure performance on real hardware.
- Look at every screenshot. A run without errors can still draw nothing.
