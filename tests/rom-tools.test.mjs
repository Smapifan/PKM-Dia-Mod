import assert from "node:assert/strict";
import test from "node:test";
import { applyIps } from "../src/ips.js";
import { detectAssetFormat, parseNarcArchive, parseNdsFileTable } from "../src/nds-assets.js";

function makePatch(records, truncate = null) {
  const parts = [Buffer.from("PATCH")];
  for (const record of records) {
    const offset = Buffer.from([record.offset >> 16, (record.offset >> 8) & 255, record.offset & 255]);
    if (record.data) {
      const data = Buffer.from(record.data);
      parts.push(offset, Buffer.from([data.length >> 8, data.length & 255]), data);
    } else {
      parts.push(offset, Buffer.from([0, 0, record.count >> 8, record.count & 255, record.value]));
    }
  }
  parts.push(Buffer.from("EOF"));
  if (truncate !== null) parts.push(Buffer.from([truncate >> 16, (truncate >> 8) & 255, truncate & 255]));
  return Buffer.concat(parts);
}

test("IPS applies literal data and RLE without changing the source", () => {
  const source = new Uint8Array(0x200);
  source[0x180] = 0x11;
  const patch = makePatch([
    { offset: 0x180, data: [0xde, 0xad, 0xbe, 0xef] },
    { offset: 0x190, count: 5, value: 0x42 }
  ]);
  const result = applyIps(source, patch);
  assert.deepEqual([...result.subarray(0x180, 0x184)], [0xde, 0xad, 0xbe, 0xef]);
  assert.deepEqual([...result.subarray(0x190, 0x195)], [0x42, 0x42, 0x42, 0x42, 0x42]);
  assert.equal(source[0x180], 0x11);
});

test("IPS supports truncation extension", () => {
  const result = applyIps(new Uint8Array(100), makePatch([], 12));
  assert.equal(result.length, 12);
});

test("IPS rejects bad signature and incomplete records", () => {
  assert.throws(() => applyIps(new Uint8Array(8), Buffer.from("NOPE")), /PATCH/);
  assert.throws(() => applyIps(new Uint8Array(8), Buffer.from("PATCH\x00\x00")), /abgeschnitten/);
});

function makeNdsWithOneFile() {
  const bytes = new Uint8Array(0xd0);
  const view = new DataView(bytes.buffer);
  view.setUint32(0x40, 0x80, true);
  view.setUint32(0x44, 12, true);
  view.setUint32(0x48, 0xa0, true);
  view.setUint32(0x4c, 8, true);
  view.setUint32(0x80, 8, true);
  view.setUint16(0x84, 0, true);
  view.setUint16(0x86, 1, true);
  bytes[0x88] = 3;
  bytes.set([0x66, 0x6f, 0x6f], 0x89);
  bytes[0x8c] = 0;
  view.setUint32(0xa0, 0xc0, true);
  view.setUint32(0xa4, 0xc4, true);
  bytes.set([1, 2, 3, 4], 0xc0);
  return bytes;
}

test("NDS FNT/FAT parser returns nested file paths and byte ranges", () => {
  const entries = parseNdsFileTable(makeNdsWithOneFile());
  assert.equal(entries.length, 1);
  assert.equal(entries[0].path, "foo");
  assert.deepEqual([entries[0].start, entries[0].end], [0xc0, 0xc4]);
});

function makeNarc() {
  const bytes = new Uint8Array(47);
  const view = new DataView(bytes.buffer);
  bytes.set(Buffer.from("NARC"), 0);
  view.setUint32(8, bytes.length, true);
  view.setUint16(0x0c, 0x10, true);
  view.setUint16(0x0e, 2, true);
  bytes.set(Buffer.from("BTAF"), 0x10);
  view.setUint32(0x14, 20, true);
  view.setUint16(0x18, 1, true);
  view.setUint32(0x1c, 0, true);
  view.setUint32(0x20, 3, true);
  bytes.set(Buffer.from("GMIF"), 0x24);
  view.setUint32(0x28, 11, true);
  bytes.set([0x41, 0x42, 0x43], 0x2c);
  return bytes;
}

test("NARC parser exposes member data and format signatures", () => {
  const archive = makeNarc();
  const members = parseNarcArchive(archive);
  assert.equal(members.length, 1);
  assert.deepEqual([...archive.subarray(members[0].start, members[0].end)], [0x41, 0x42, 0x43]);
  assert.equal(detectAssetFormat(new TextEncoder().encode("RGCN")), "NCGR-Grafik / Tiles");
});