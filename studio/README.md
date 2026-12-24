# PKM Game Studio v0.1

A first, browser-based editor integrated into **PKM-Dia-Mod**. It is a separate original-game workspace and does not modify the existing ROM patcher.

## Open the editor

After GitHub Pages deploys the repository, open:

`https://smapifan.github.io/PKM-Dia-Mod/studio/`

Or open `index.html` locally in a modern browser.

## v0.1 features

- Original-engine project metadata and target selection (GBA, NDS, Android, Desktop).
- Creature database editor with types, stats and descriptions.
- 16×10 tile-map painter.
- Import user-provided asset files into project data.
- Import/export project JSON.
- Python build tool that validates a project and creates a portable `.pkmgame` ZIP package when supplied with a local `assets/` directory.

## Build a project package

Requires Python 3.10+.

1. Export `project.json` from the web editor.
2. Put imported binary assets in an `assets/` folder beside it (preserve filenames).
3. Run:

```bash
python studio/build.py project.json --target project
```

This creates `project.pkmgame` (or use `--output path/to/output.pkmgame`).

## Honest platform status

The platform selectors are project metadata only in v0.1. Native GBA `.gba`, NDS `.nds`, Android `.apk`, and desktop executables are **not yet built**. Those require the original runtime and platform-specific toolchains; this version deliberately refuses those targets instead of generating fake/invalid binaries. The project package is the first working build target.

## Next milestones

1. Define the shared engine data/runtime contract.
2. Implement the original 2D runtime and map/asset loader.
3. Add GBA and NDS runtime backends and reproducible devkitPro builds.
4. Add desktop runtime, then Android packaging.
5. Add battle, encounter, dialogue, item and save-game editors.
