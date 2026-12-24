# PKM-Dia-Mod — ROM Patcher

A static, GitHub Pages-ready browser tool focused on patching a user-provided Nintendo DS ROM. It does not include a ROM, game assets, BIOS, or emulator core.

## Main features
- Select a local NDS/SRL ROM.
- Apply an IPS patch in the browser.
- Export the patched ROM as a separate file; the source ROM is never overwritten.
- Import and export a separate emulator/game save file (commonly .sav, also .dat/.bin).
- All file processing happens locally in the browser. Files are not uploaded to a server.

## Supported patch format
IPS is currently supported. The tool checks the IPS signature, record boundaries, RLE records, and EOF marker. Always use a patch made for the exact ROM revision you own. A syntactically valid IPS patch is not proof that it is compatible with a particular ROM.

## Save files
The save manager imports a save file as raw bytes and exports those same bytes unchanged. It does not decode, edit, or synchronize save data with a game. Without an emulator, it cannot create an in-game save or load one into a running game.

## Optional player
A Nintendo DS player/emulator is not included in this version. The patcher is fully usable without one. A future player integration must use a legally distributable emulator core and comply with its license.

## Run locally
Open index.html in a modern browser, or serve this directory with a static HTTP server. No build step or framework is required.

## GitHub Pages
Enable Settings → Pages → Build and deployment → Source → GitHub Actions. The workflow at .github/workflows/pages.yml deploys the repository root.

## Legal note
Use only ROMs and save files you are legally entitled to use. Do not upload or distribute copyrighted ROMs, BIOS files, or extracted game assets. This fan tool is not affiliated with Nintendo or The Pokémon Company.