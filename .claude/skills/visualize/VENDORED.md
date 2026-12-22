# Vendored copy

- Source: https://github.com/Aaryan1524/Visualize (MIT, see LICENSE)
- Commit: 075617cb7c3597632b743721a0a476c509ce5199
- Omitted to save about 135 MB: `.github/`, `gallery/lessons/`, `gallery/media/`
  and the prerecorded narration JSON under `examples/`. Example builds are silent
  without it.
- Setup: Node.js 24+, then `pnpm install --frozen-lockfile` in this directory.
- Known limits of this copy: 25 of 1068 upstream tests fail because they read the
  omitted gallery files. Finding, reopening or answering questions about the
  prebuilt gallery lessons, and building the gallery site, need the full clone.
  Building new lessons is unaffected.
