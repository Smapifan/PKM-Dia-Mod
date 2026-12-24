# PKM-Dia-Mod — Nintendo DS Modding Workbench

A static browser-based workbench for Nintendo DS ROM patching, local play testing, save management, and ROM asset inspection. It is designed around Pokémon Diamond / Pearl modding, but its patcher and low-level file readers are not limited to one title.

**No ROM, game asset, save, Nintendo BIOS dump, or commercial firmware is included.** The browser processes files selected by the user locally; it does not upload those files to a PKM-Dia-Mod server.

## Main areas

### 1. ROM Patcher
- Load a user-provided .nds or .srl file.
- Apply IPS patches (literal records, RLE records, and the optional truncate extension).
- Export the result as a new ROM file. The original source bytes are not overwritten.
- A syntactically valid IPS file is not proof that it matches a particular ROM revision. Always keep an untouched backup.

### 2. Nintendo DS Player
- The GitHub Pages build fetches and compiles the browser-facing melonDS WebAssembly engine from a pinned upstream source commit.
- Load the selected base ROM or the patched ROM.
- Display both DS screens and choose a screen arrangement.
- Keyboard, touch-screen and gamepad input are supported by the upstream player API.
- An optional imported .sav is passed to the emulator before the game starts.
- The player reads the live save from the emulator and stores it in browser IndexedDB, keyed by the SHA-256 hash of the ROM being played. The current save can be exported as a .sav file.

The threaded WebAssembly build needs SharedArrayBuffer and cross-origin isolation. GitHub Pages cannot configure the required response headers, so this project includes the upstream service-worker helper. Open the published site with ?coi=1 once, for example:

    https://<your-account>.github.io/PKM-Dia-Mod/?coi=1

Use HTTPS or localhost. A file:// launch is not supported for the emulator. Some older devices or browsers may not provide enough memory or WebAssembly performance for larger DS games. This integration is not yet verified on every browser/device.

### 3. Asset Lab
- Read the Nintendo DS FNT/FAT file tables and show the ROM's internal file paths.
- Search files by path and inspect format signatures.
- Open NARC archives and list their members.
- Export a raw ROM file or a NARC member.

The Asset Lab can replace a selected ROM file or a selected NARC member using an edited local binary file. It rebuilds standard three-block NARC archives, updates the ROM FAT entry, appends a resized file on an aligned boundary, and recalculates the DS header CRC. Keep a backup and test the modified ROM. It is **not yet a full visual sprite editor**: it does not convert NCGR/NCLR/NSCR/NCER/NANR data into an editable PNG or edit palettes interactively.

For a visual graphics-editing step, use [NitroViewer](https://nitroviewer.com/). Open your own ROM there, inspect supported Nitro graphics, export/edit supported images, then import/replace them and save a separate modified ROM. Load that result back into PKM-Dia-Mod to test it. You can also use Asset Lab's Replace button with a compatible edited binary to replace a selected file or NARC member. NitroViewer is a separate editor, not embedded into this page.

For Pokémon Diamond / Pearl overworld sprites, the documented archive is mmodel/mmodel.narc; the cited Gen IV guide lists Lucas's walking/running entry as 90 and Dawn's as 91. See the [overworld sprite guide](https://ds-pokemon-hacking.github.io/docs/generation-iv/guides/overworld_sprites/). Archive indexes can vary by game/revision, so confirm the member visually before replacing anything.

### 4. Save Manager
- Import .sav, .dsv, .dat, or .bin bytes.
- A save imported before starting is passed to the emulator at ROM load.
- If the emulator is running, importing calls the emulator's save-loading API and reloads the cartridge.
- Export the current emulator save as a file.
- The player also stores save updates locally in IndexedDB. Browser storage is not a substitute for exporting regular backups.

## Synthetic IPS test package

The Pages workflow generates examples/PKM-Dia-Mod-Test-Patch.zip. It contains:
- PKM_TEST_ONLY.nds: a 512-byte artificial test file. It is **not a real or bootable game**.
- PKM_Test_Patch.ips: a valid IPS test patch with literal and RLE records.
- README.txt: expected output bytes for checking the patcher.

Use this package only to verify patch selection, patch application, and export. The player cannot boot this synthetic file.

You can also regenerate it locally with: python3 scripts/create-example-patch.py

## Build and deploy

1. Open the repository's **Settings → Pages**.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Push to main or run **Build and deploy PKM-Dia-Mod** manually in the Actions tab.
4. The workflow tests the ROM parsers, checks JavaScript syntax, creates the sample patch, checks out the pinned emulator source (including submodules), builds it with Emscripten 6.0.13, packages its browser runtime, and deploys the static site.

The emulator build is large and may take several minutes. The first Actions run is the point at which the full upstream WebAssembly compile is actually tested. A successful repository commit does not, by itself, prove that the Pages workflow completed successfully.

## Third-party emulator source and license

The browser player is based on [soyangelromero/melonds-wasm](https://github.com/soyangelromero/melonds-wasm), pinned to commit 37949881cd6fb6240d69818d4fa899dd812b9cf5. The upstream project is GPL-3.0 and includes melonDS DS v1.4.0. The Pages workflow includes its upstream LICENSE, THIRD_PARTY.md, and API contract in the published package. Corresponding source is available in the linked upstream repository at the pinned commit.

The optional coi-sw.js helper is based on the MIT-licensed technique from [gzuidhof/coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker); attribution is in the file header.

## Legal and safety notes

Use only ROMs and save files you are legally entitled to use. Do not distribute copyrighted ROMs, extracted commercial game assets, BIOS dumps, or firmware. This tool is a fan-made project and is not affiliated with Nintendo or The Pokémon Company.
## Pokémon Mod Studio — Generation IV portable projects

The Mod Studio adds a portable JSON-based project format (`.pkmmod`, JSON text):
- Project metadata and explicit Generation IV game compatibility.
- Asset records store the internal ROM path, optional NARC member ID, detected format, byte size, and replacement bytes as Base64.
- Asset records can be applied to another supported Gen IV ROM when the internal path and member mapping exist. Per-game path overrides can be added in each asset's `targetPaths` object.
- Encounter records and translation records are editable structured JSON arrays and travel with the mod project.
- Mod asset changes can be exported as a binary IPS diff against the selected base ROM.

### Portability boundaries

A matching path or NARC member index is a useful locator, not proof that two games use identical data semantics. Review the target archive/member before applying. Encounter and translation records are preserved as portable structured data, but are **not written into a ROM yet**: that requires a tested parser/writer for each specific game, region, language and revision. The tool deliberately refuses to pretend that generic JSON can be inserted safely without such an adapter.

Example translation record:
```json
{ "key": "dialogue.example.001", "values": { "de": "Hallo!", "en": "Hello!" } }
```

Example encounter record:
```json
{ "game": "diamond", "location": "route-example", "method": "grass", "slots": [{ "species": 25, "minLevel": 3, "maxLevel": 5, "rate": 20 }] }
```
