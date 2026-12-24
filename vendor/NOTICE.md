# Third-party emulator notice

PKM-Dia-Mod integrates the browser-facing WebAssembly build from:

- Project: https://github.com/soyangelromero/melonds-wasm
- Pinned source commit: \`37949881cd6fb6240d69818d4fa899dd812b9cf5\`
- License: GNU GPL version 3.0
- Upstream core: melonDS DS v1.4.0 (GPL-3.0)

The GitHub Pages workflow checks out this exact commit with its submodules, builds it with the upstream Emscripten 6.0.13 build image, and packages the browser runtime. The resulting package includes the upstream \`LICENSE\` and \`THIRD_PARTY.md\`.

The complete corresponding source is available from the upstream repository at the pinned commit above. The project does not include commercial ROMs, Nintendo BIOS dumps, or firmware images. Users must provide their own legally obtained game files.

The service-worker isolation helper at \`/coi-sw.js\` is adapted from the MIT-licensed technique in https://github.com/gzuidhof/coi-serviceworker; its attribution is included in the file header.