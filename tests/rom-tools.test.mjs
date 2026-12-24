import assert from "node:assert/strict";
import test from "node:test";
import { applyIps } from "../src/ips.js";
import { detectAssetFormat, parseNarcArchive, parseNdsFileTable, replaceNarcMember, replaceNdsFile } from "../src/nds-assets.js";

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
  assert.throws(() => applyIps(new Uint8Array(8), Buffer.from("PATCH\x00\x00\x00")), /abgeschnitten/);
});

function makeNdsWithOneFile() {
  const bytes = new Uint8Array(0x400);
  const view = new DataView(bytes.buffer);
  view.setUint32(0x40, 0x180, true);
  view.setUint32(0x44, 12, true);
  view.setUint32(0x48, 0x1a0, true);
  view.setUint32(0x4c, 8, true);
  view.setUint32(0x180, 8, true);
  view.setUint16(0x184, 0, true);
  view.setUint16(0x186, 1, true);
  bytes[0x188] = 3;
  bytes.set([0x66, 0x6f, 0x6f], 0x189);
  bytes[0x18c] = 0;
  view.setUint32(0x1a0, 0x300, true);
  view.setUint32(0x1a4, 0x304, true);
  bytes.set([1, 2, 3, 4], 0x300);
  return bytes;
}

test("NDS FNT/FAT parser returns nested file paths and byte ranges", () => {
  const entries = parseNdsFileTable(makeNdsWithOneFile());
  assert.equal(entries.length, 1);
  assert.equal(entries[0].path, "foo");
  assert.deepEqual([entries[0].start, entries[0].end], [0x300, 0x304]);
});

function makeNarc() {
  const bytes = new Uint8Array(55);
  const view = new DataView(bytes.buffer);
  bytes.set(Buffer.from("NARC"), 0);
  view.setUint32(8, bytes.length, true);
  view.setUint16(0x0c, 0x10, true);
  view.setUint16(0x0e, 3, true);
  bytes.set(Buffer.from("BTAF"), 0x10);
  view.setUint32(0x14, 20, true);
  view.setUint16(0x18, 1, true);
  view.setUint32(0x1c, 0, true);
  view.setUint32(0x20, 3, true);
  bytes.set(Buffer.from("BTNF"), 0x24);
  view.setUint32(0x28, 8, true);
  bytes.set(Buffer.from("GMIF"), 0x2c);
  view.setUint32(0x30, 11, true);
  bytes.set([0x41, 0x42, 0x43], 0x34);
  return bytes;
}

test("NARC parser exposes member data and format signatures", () => {
  const archive = makeNarc();
  const members = parseNarcArchive(archive);
  assert.equal(members.length, 1);
  assert.deepEqual([...archive.subarray(members[0].start, members[0].end)], [0x41, 0x42, 0x43]);
  assert.equal(detectAssetFormat(new TextEncoder().encode("RGCN")), "NCGR-Grafik / Tiles");
});

test("NARC replacement rebuilds member table and retains the other blocks", () => {
  const archive = makeNarc();
  const replaced = replaceNarcMember(archive, 0, new Uint8Array([0x50, 0x4b, 0x4d, 0x21]));
  const members = parseNarcArchive(replaced);
  assert.equal(members.length, 1);
  assert.deepEqual(
    [...replaced.subarray(members[0].start, members[0].end)],
    [0x50, 0x4b, 0x4d, 0x21]
  );
  assert.equal(new TextDecoder().decode(replaced.subarray(0x24, 0x28)), "BTNF");
});

test("NDS file replacement updates the FAT when a file grows", () => {
  const source = makeNdsWithOneFile();
  const entry = parseNdsFileTable(source)[0];
  const replaced = replaceNdsFile(source, entry, new Uint8Array([9, 8, 7, 6, 5]));
  const nextEntry = parseNdsFileTable(replaced)[0];
  assert.equal(nextEntry.size, 5);
  assert.equal(nextEntry.start % 0x200, 0);
  assert.deepEqual([...replaced.subarray(nextEntry.start, nextEntry.end)], [9, 8, 7, 6, 5]);
  assert.equal(new DataView(replaced.buffer).getUint32(0x80, true), replaced.length);
});
import { readNdsBannerInfo, patchNdsBannerTitle, createIpsDiff } from "../src/nds-banner.js";

function makeBannerRom() {
  const rom = new Uint8Array(0x2000);
  const view = new DataView(rom.buffer);
  view.setUint32(0x68, 0x400, true);
  view.setUint16(0x400, 1, true);
  return rom;
}

test("NDS banner title patch updates header, all languages and CRC fields", () => {
  const source = makeBannerRom();
  const patched = patchNdsBannerTitle(source, "POKEMON DARK");
  const info = readNdsBannerInfo(patched);
  assert.equal(info.titles.length, 6);
  assert.ok(info.titles.every((entry) => entry.title === "POKEMON DARK"));
  assert.equal(new TextDecoder().decode(patched.subarray(0, 12)).replace(/\0+$/, ""), "POKEMON DARK");
  assert.notDeepEqual([...patched.subarray(0x402, 0x404)], [...source.subarray(0x402, 0x404)]);
  assert.deepEqual([...source.subarray(0, 12)], Array(12).fill(0));
});

test("IPS diff reproduces the title-patched ROM", async () => {
  const source = makeBannerRom();
  const patched = patchNdsBannerTitle(source, "DARK VERSION");
  const patch = createIpsDiff(source, patched);
  const { applyIps } = await import("../src/ips.js");
  assert.deepEqual(applyIps(source, patch), patched);
});

import { createModProject, validateModProject, exportModProject, importModProject, applyPortableAssets, bytesToBase64 } from "../src/mod-studio.js";

test("portable Gen IV mod project validates and survives JSON round-trip", () => {
  const project = createModProject({ id: "test.gen4", name: "Test Mod", author: "Smapifan" });
  project.encounters.push({ game: "diamond", location: "route-201", method: "grass", slots: [] });
  project.translations.push({ key: "test.hello", values: { de: "Hallo", en: "Hello" } });
  assert.deepEqual(validateModProject(project), []);
  const restored = importModProject(exportModProject(project));
  assert.equal(restored.mod.id, "test.gen4");
  assert.equal(restored.translations[0].values.en, "Hello");
});

test("portable asset records apply by internal ROM path and NARC member id", () => {
  const source = makeNdsWithOneFile();
  const project = createModProject({ id: "test.asset", name: "Asset Test" });
  project.assets.push({
    path: "foo",
    memberId: null,
    name: "foo",
    format: "Binary",
    size: 3,
    data: bytesToBase64(new Uint8Array([8, 7, 6])),
    targetPaths: {}
  });
  const result = applyPortableAssets(source, project);
  const entry = parseNdsFileTable(result.rom)[0];
  assert.deepEqual([...result.rom.subarray(entry.start, entry.end)], [8, 7, 6]);
  assert.equal(result.applied.length, 1);
});
