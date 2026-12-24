function bytesOf(input) { return input instanceof Uint8Array ? input : new Uint8Array(input); }

function crc16Ccitt(bytes, start, end) {
  let crc = 0xffff;
  for (let i = start; i < end; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      crc &= 0xffff;
    }
  }
  return crc;
}

export function readNdsBannerInfo(input) {
  const rom = bytesOf(input);
  if (rom.length < 0x160) throw new Error("NDS-Header ist unvollständig.");
  const view = new DataView(rom.buffer, rom.byteOffset, rom.byteLength);
  const offset = view.getUint32(0x68, true);
  if (!offset) return { available: false, reason: "Diese ROM besitzt keinen Banner." };
  if (offset + 0x20 > rom.length) throw new Error("Banner-Offset liegt außerhalb der ROM.");
  const version = view.getUint16(offset, true);
  const sizes = new Map([[1, 0x840], [2, 0x940], [3, 0xa40]]);
  const size = sizes.get(version);
  if (!size) throw new Error("Nicht unterstützte Banner-Version 0x" + version.toString(16) + ". Unterstützt werden Version 1, 2 und 3.");
  if (offset + size > rom.length) throw new Error("Der Banner ist unvollständig.");
  const titles = [];
  const labels = ["Japanisch", "Englisch", "Französisch", "Deutsch", "Italienisch", "Spanisch"];
  for (let language = 0; language < 6; language++) {
    const start = offset + 0x240 + language * 0x100;
    let title = "";
    for (let pos = start; pos + 1 < start + 0x100; pos += 2) {
      const code = view.getUint16(pos, true);
      if (code === 0) break;
      title += String.fromCharCode(code);
    }
    titles.push({ language, label: labels[language], title });
  }
  return { available: true, offset, version, size, titles };
}

export function patchNdsBannerTitle(input, titleInput) {
  const source = bytesOf(input);
  if (source.length < 0x160) throw new Error("NDS-Header ist unvollständig.");
  const title = String(titleInput ?? "").trim();
  if (!title) throw new Error("Bitte gib einen Titel ein.");
  if (title.length > 128) throw new Error("Der Banner-Titel darf höchstens 128 Zeichen lang sein.");
  const info = readNdsBannerInfo(source);
  if (!info.available) throw new Error(info.reason);
  const output = source.slice();
  const view = new DataView(output.buffer);
  const headerTitle = title.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").slice(0, 12);
  for (let i = 0; i < 12; i++) output[i] = i < headerTitle.length ? headerTitle.charCodeAt(i) : 0;
  for (let language = 0; language < 6; language++) {
    const start = info.offset + 0x240 + language * 0x100;
    for (let i = 0; i < 128; i++) {
      const code = i < title.length ? title.charCodeAt(i) : 0;
      view.setUint16(start + i * 2, code, true);
    }
  }
  view.setUint16(info.offset + 2, crc16Ccitt(output, info.offset + 0x20, info.offset + info.size), true);
  view.setUint16(0x15e, crc16Ccitt(output, 0, 0x15e), true);
  return output;
}

export function createIpsDiff(originalInput, modifiedInput) {
  const original = bytesOf(originalInput);
  const modified = bytesOf(modifiedInput);
  const parts = [new Uint8Array([0x50, 0x41, 0x54, 0x43, 0x48])];
  let cursor = 0;
  while (cursor < modified.length) {
    if (cursor < original.length && original[cursor] === modified[cursor]) { cursor++; continue; }
    const start = cursor;
    const data = [];
    while (cursor < modified.length && data.length < 0xffff &&
      (cursor >= original.length || original[cursor] !== modified[cursor])) {
      data.push(modified[cursor++]);
    }
    if (start > 0xffffff) throw new Error("IPS kann keine Offsets über 0xFFFFFF speichern.");
    parts.push(new Uint8Array([start >>> 16, (start >>> 8) & 255, start & 255, data.length >>> 8, data.length & 255, ...data]));
  }
  parts.push(new Uint8Array([0x45, 0x4f, 0x46]));
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const patch = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) { patch.set(part, offset); offset += part.length; }
  return patch;
}
