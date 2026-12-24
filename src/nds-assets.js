const MAGIC_NAMES = {
  NARC: "NARC-Archiv",
  RLCN: "NCLR-Palette",
  RGCN: "NCGR-Grafik / Tiles",
  RCSN: "NSCR-Bildschirmkarte",
  RECN: "NCER-Sprite-Zellen",
  RNAN: "NANR-Animation",
  BMD0: "3D-Modell",
  BTX0: "3D-Texturen",
  SDAT: "Sound-Archiv",
  RSEQ: "SSEQ-Musiksequenz",
  RSTM: "STRM-Audio",
};

function asBytes(input) {
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

function ascii(bytes, offset, length = 4) {
  if (offset < 0 || offset + length > bytes.length) return "";
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function checkedRange(offset, size, total, label) {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) ||
      offset < 0 || size < 0 || offset + size > total) {
    throw new Error(label + " liegt außerhalb der ROM.");
  }
}

export function detectAssetFormat(input) {
  const bytes = asBytes(input);
  const magic = ascii(bytes, 0, 4);
  return MAGIC_NAMES[magic] || (magic ? "Rohdatei (" + magic + ")" : "Rohdatei");
}

export function parseNdsFileTable(input) {
  const rom = asBytes(input);
  if (rom.length < 0x50) throw new Error("Die Datei ist zu klein für einen Nintendo-DS-Header.");

  const view = new DataView(rom.buffer, rom.byteOffset, rom.byteLength);
  const fntOffset = view.getUint32(0x40, true);
  const fntSize = view.getUint32(0x44, true);
  const fatOffset = view.getUint32(0x48, true);
  const fatSize = view.getUint32(0x4c, true);

  checkedRange(fntOffset, fntSize, rom.length, "FNT");
  checkedRange(fatOffset, fatSize, rom.length, "FAT");
  if (fntSize < 8 || fatSize < 8 || fatSize % 8 !== 0) {
    throw new Error("FNT/FAT-Tabellen fehlen oder sind ungültig. Ist das eine normale NDS-ROM?");
  }

  const dirCount = view.getUint16(fntOffset + 6, true);
  const fileCount = Math.floor(fatSize / 8);
  if (dirCount < 1 || dirCount > 4096 || dirCount * 8 > fntSize) {
    throw new Error("Die FNT-Verzeichnistabelle ist ungültig.");
  }

  const entries = [];
  const visited = new Set();
  const maxEntries = Math.min(fileCount + dirCount + 1, 200000);
  let scanned = 0;

  function walkDirectory(directoryId, parentPath, depth) {
    if (depth > 64) throw new Error("Die ROM enthält eine zu tiefe Verzeichnisstruktur.");
    const directoryIndex = directoryId - 0xf000;
    if (directoryIndex < 0 || directoryIndex >= dirCount) {
      throw new Error("Ungültige Verzeichnis-ID in der FNT-Tabelle.");
    }
    if (visited.has(directoryId)) return;
    visited.add(directoryId);

    const record = fntOffset + directoryIndex * 8;
    const subtableOffset = view.getUint32(record, true);
    let nextFileId = view.getUint16(record + 4, true);
    let cursor = fntOffset + subtableOffset;
    const fntEnd = fntOffset + fntSize;
    if (cursor < fntOffset || cursor >= fntEnd) throw new Error("Ungültiger FNT-Untertabellen-Offset.");

    while (cursor < fntEnd) {
      const flags = rom[cursor++];
      if (flags === 0) break;
      const isDirectory = (flags & 0x80) !== 0;
      const nameLength = flags & 0x7f;
      if (nameLength === 0 || cursor + nameLength > fntEnd) {
        throw new Error("Ein Dateiname in der FNT-Tabelle ist beschädigt.");
      }
      const name = new TextDecoder().decode(rom.subarray(cursor, cursor + nameLength)).replace(/[\\/]/g, "_");
      cursor += nameLength;
      scanned++;
      if (scanned > maxEntries) throw new Error("Zu viele Einträge in der ROM-Dateistruktur.");

      if (isDirectory) {
        if (cursor + 2 > fntEnd) throw new Error("FNT-Verzeichniseintrag ist unvollständig.");
        const childId = view.getUint16(cursor, true);
        cursor += 2;
        walkDirectory(childId, parentPath + name + "/", depth + 1);
      } else {
        const fileId = nextFileId++;
        const fatEntry = fatOffset + fileId * 8;
        if (fileId >= fileCount || fatEntry + 8 > fatOffset + fatSize) continue;
        const start = view.getUint32(fatEntry, true);
        const end = view.getUint32(fatEntry + 4, true);
        if (end < start || end > rom.length) continue;
        entries.push({
          id: fileId,
          path: parentPath + name,
          name,
          start,
          end,
          size: end - start,
        });
      }
    }
  }

  walkDirectory(0xf000, "", 0);
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return entries;
}

export function parseNarcArchive(input) {
  const bytes = asBytes(input);
  if (ascii(bytes, 0, 4) !== "NARC") throw new Error("Datei ist kein NARC-Archiv.");
  if (bytes.length < 0x20) throw new Error("NARC-Archiv ist zu klein.");

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declaredSize = view.getUint32(8, true);
  if (declaredSize > bytes.length || declaredSize < 0x10) throw new Error("NARC-Dateigröße ist ungültig.");
  const blockCount = view.getUint16(0x0e, true);
  let cursor = view.getUint16(0x0c, true) || 0x10;
  let members = null;
  let dataStart = null;

  for (let block = 0; block < blockCount; block++) {
    checkedRange(cursor, 8, declaredSize, "NARC-Block");
    const magic = ascii(bytes, cursor, 4);
    const blockSize = view.getUint32(cursor + 4, true);
    if (blockSize < 8) throw new Error("NARC-Blockgröße ist ungültig.");
    checkedRange(cursor, blockSize, declaredSize, "NARC-Block");

    if (magic === "BTAF" || magic === "FATB") {
      if (blockSize < 12) throw new Error("NARC-FATB-Block ist unvollständig.");
      const count = view.getUint16(cursor + 8, true);
      if (12 + count * 8 > blockSize) throw new Error("NARC-Dateitabelle ist unvollständig.");
      members = [];
      for (let i = 0; i < count; i++) {
        const offset = view.getUint32(cursor + 12 + i * 8, true);
        const end = view.getUint32(cursor + 16 + i * 8, true);
        if (end < offset) throw new Error("NARC-Dateieintrag ist ungültig.");
        members.push({ id: i, offset, end });
      }
    } else if (magic === "GMIF" || magic === "FIMG") {
      dataStart = cursor + 8;
    }
    cursor += blockSize;
  }

  if (!members || dataStart === null) throw new Error("NARC benötigt eine FATB- und FIMG-Datentabelle.");
  return members.map((member) => {
    checkedRange(dataStart + member.offset, member.end - member.offset, declaredSize, "NARC-Mitglied");
    return {
      id: member.id,
      name: "File_" + String(member.id).padStart(4, "0") + ".bin",
      start: dataStart + member.offset,
      end: dataStart + member.end,
      size: member.end - member.offset,
    };
  });
}
