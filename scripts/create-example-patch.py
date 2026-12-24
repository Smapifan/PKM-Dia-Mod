#!/usr/bin/env python3
"""Create a tiny, synthetic NDS-shaped test file and a matching IPS patch.

The sample is deliberately NOT a bootable game ROM and contains no Pokémon assets.
It exists only to test file selection, IPS parsing, applying, and exporting.
"""
from pathlib import Path
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "examples"
OUT.mkdir(parents=True, exist_ok=True)

rom = bytearray(0x200)
rom[0:12] = b"PKM TEST ONLY"
rom[0x0C:0x10] = b"TEST"
rom[0x20:0x24] = b"TEST"
rom[0x180:0x184] = b"BASE"
rom[0x190:0x195] = b"-----"

# IPS: PATCH + (24-bit offset, 16-bit size, bytes) + RLE + EOF.
patch = bytearray(b"PATCH")
patch += bytes.fromhex("000180") + struct.pack(">H", 4) + bytes.fromhex("DEADBEEF")
patch += bytes.fromhex("000190") + b"\x00\x00" + struct.pack(">H", 5) + b"\x42"
patch += b"EOF"

rom_path = OUT / "PKM_TEST_ONLY.nds"
patch_path = OUT / "PKM_Test_Patch.ips"
readme_path = OUT / "README.txt"
zip_path = OUT / "PKM-Dia-Mod-Test-Patch.zip"

rom_path.write_bytes(rom)
patch_path.write_bytes(patch)
readme_path.write_text(
    """PKM-Dia-Mod – synthetisches IPS-Testpaket

WICHTIG:
Diese 512-Byte-Datei ist eine künstliche Testdatei mit NDS-Dateiendung.
Sie enthält KEIN Pokémon-Spiel, keine Nintendo-Spielinhalte und ist NICHT bootfähig.
Der Player kann sie deshalb nicht starten. Verwende sie ausschließlich im ROM-Patcher.

Test:
1. PKM_TEST_ONLY.nds im Bereich ROM Patcher auswählen.
2. PKM_Test_Patch.ips auswählen.
3. „Patch anwenden“ drücken.
4. Die gepatchte Datei exportieren.

Erwartete Bytes in der exportierten Datei:
- Offset 0x180 bis 0x183: DE AD BE EF
- Offset 0x190 bis 0x194: 42 42 42 42 42

Die ursprüngliche Testdatei bleibt unverändert.
""",
    encoding="utf-8",
)
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    archive.write(rom_path, rom_path.name)
    archive.write(patch_path, patch_path.name)
    archive.write(readme_path, readme_path.name)

print(f"Created {zip_path}")
print(f"ROM: {len(rom)} bytes, IPS: {len(patch)} bytes")
