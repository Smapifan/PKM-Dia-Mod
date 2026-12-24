// Memory-conscious IPS parser. The source ROM is never modified.
export function applyIps(source, patchBuffer) {
  const rom = source instanceof Uint8Array ? source : new Uint8Array(source);
  const patch = patchBuffer instanceof Uint8Array ? patchBuffer : new Uint8Array(patchBuffer);
  if (patch.length < 8 || String.fromCharCode(...patch.subarray(0, 5)) !== "PATCH") {
    throw new Error("Ungültige IPS-Datei: PATCH-Signatur fehlt.");
  }

  const records = [];
  let cursor = 5;
  let outputLength = rom.length;
  let truncateLength = null;
  let foundEOF = false;

  while (cursor < patch.length) {
    if (cursor + 3 <= patch.length &&
        patch[cursor] === 0x45 && patch[cursor + 1] === 0x4f && patch[cursor + 2] === 0x46) {
      cursor += 3;
      foundEOF = true;
      if (cursor + 3 === patch.length) {
        truncateLength = (patch[cursor] << 16) | (patch[cursor + 1] << 8) | patch[cursor + 2];
        cursor += 3;
      }
      break;
    }

    if (cursor + 5 > patch.length) throw new Error("IPS-Datei ist abgeschnitten.");
    const offset = (patch[cursor] << 16) | (patch[cursor + 1] << 8) | patch[cursor + 2];
    cursor += 3;
    const size = (patch[cursor] << 8) | patch[cursor + 1];
    cursor += 2;

    if (size > 0) {
      if (cursor + size > patch.length) throw new Error("IPS-Datensatz ist unvollständig.");
      const data = patch.subarray(cursor, cursor + size);
      records.push({ offset, data, count: size, value: null });
      cursor += size;
      outputLength = Math.max(outputLength, offset + size);
    } else {
      if (cursor + 3 > patch.length) throw new Error("IPS-RLE-Datensatz ist unvollständig.");
      const count = (patch[cursor] << 8) | patch[cursor + 1];
      const value = patch[cursor + 2];
      cursor += 3;
      if (count === 0) throw new Error("Leerer IPS-RLE-Datensatz.");
      records.push({ offset, data: null, count, value });
      outputLength = Math.max(outputLength, offset + count);
    }
  }

  if (!foundEOF) throw new Error("IPS-Endmarker EOF fehlt.");
  if (cursor !== patch.length) throw new Error("Unerwartete Daten hinter dem IPS-Endmarker.");

  if (truncateLength !== null) outputLength = truncateLength;
  const output = new Uint8Array(outputLength);
  output.set(rom.subarray(0, Math.min(rom.length, outputLength)));

  for (const record of records) {
    if (record.offset >= outputLength) continue;
    const length = Math.min(record.count, outputLength - record.offset);
    if (record.data) {
      output.set(record.data.subarray(0, length), record.offset);
    } else {
      output.fill(record.value, record.offset, record.offset + length);
    }
  }
  return output;
}
