# POKEMON DARK — NDS header-title IPS

File: `POKEMON-DARK-header-title-only.ips`

This IPS writes the 12-byte NDS header title at offset `0x000000` to:

`POKEMON DARK`

## Important limitations

- This is a header-title-only test patch.
- It does not update the NDS header CRC because that checksum depends on the exact source ROM header.
- It does not modify the title strings stored in the NDS banner, the in-game title screen, dialogue, or game content.
- Use only with a ROM you are legally entitled to use, and keep an unmodified backup.
- If an emulator reports a header checksum warning, that is expected for this preliminary patch.

This file contains no Pokémon ROM data or game assets.
