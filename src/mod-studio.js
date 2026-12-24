import { parseNdsFileTable, parseNarcArchive, replaceNarcMember, replaceNdsFile } from "./nds-assets.js";

export const MOD_FORMAT = "pkm-mod";
export const MOD_FORMAT_VERSION = 1;

export function createModProject({ id = "smapifan.custom-mod", name = "Untitled Gen IV Mod", version = "1.0.0", author = "Smapifan", baseGameCode = "" } = {}) {
  return {
    format: MOD_FORMAT,
    formatVersion: MOD_FORMAT_VERSION,
    mod: { id, name, version, author },
    compatibility: {
      generation: 4,
      games: ["diamond", "pearl", "platinum", "heartgold", "soulsilver"],
      baseGameCode,
      strategy: "internal-path-and-explicit-member-mapping"
    },
    assets: [],
    encounters: [],
    translations: [],
    metadata: { createdWith: "PKM-Dia-Mod Studio", schema: "gen4-portable" }
  };
}

export function validateModProject(project) {
  const errors = [];
  if (!project || typeof project !== "object" || Array.isArray(project)) return ["Mod-Projekt muss ein JSON-Objekt sein."];
  if (project.format !== MOD_FORMAT) errors.push('Ungültiges Format: erwartet wird "pkm-mod".');
  if (project.formatVersion !== MOD_FORMAT_VERSION) errors.push("Nicht unterstützte Mod-Format-Version.");
  if (!project.mod || typeof project.mod !== "object") errors.push("Mod-Metadaten fehlen.");
  else {
    for (const key of ["id", "name", "version", "author"]) {
      if (typeof project.mod[key] !== "string" || !project.mod[key].trim()) errors.push("Mod-Feld fehlt: " + key);
    }
  }
  for (const key of ["assets", "encounters", "translations"]) {
    if (!Array.isArray(project[key])) errors.push("Feld muss eine Liste sein: " + key);
  }
  if (Array.isArray(project.assets)) {
    project.assets.forEach((asset, index) => {
      if (!asset || typeof asset.path !== "string" || !asset.path) errors.push("Asset " + index + ": ROM-Pfad fehlt.");
      if (typeof asset.data !== "string" || !asset.data) errors.push("Asset " + index + ": Base64-Daten fehlen.");
      if (asset.memberId !== null && asset.memberId !== undefined &&
          (!Number.isInteger(asset.memberId) || asset.memberId < 0)) errors.push("Asset " + index + ": NARC-Mitglied-ID ist ungültig.");
    });
  }
  if (Array.isArray(project.translations)) {
    project.translations.forEach((entry, index) => {
      if (!entry || typeof entry.key !== "string" || !entry.key) errors.push("Übersetzung " + index + ": Schlüssel fehlt.");
      if (!entry.values || typeof entry.values !== "object" || Array.isArray(entry.values)) errors.push("Übersetzung " + index + ": Sprachwerte fehlen.");
    });
  }
  if (Array.isArray(project.encounters)) {
    project.encounters.forEach((entry, index) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) errors.push("Encounter " + index + ": Eintrag muss ein Objekt sein.");
    });
  }
  return errors;
}

export function bytesToBase64(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

export function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function exportModProject(project) {
  const errors = validateModProject(project);
  if (errors.length) throw new Error(errors.join("\n"));
  return JSON.stringify(project, null, 2);
}

export function importModProject(text) {
  let project;
  try { project = JSON.parse(text); }
  catch (error) { throw new Error("Mod-Datei enthält kein gültiges JSON: " + error.message); }
  const errors = validateModProject(project);
  if (errors.length) throw new Error(errors.join("\n"));
  return project;
}

/**
 * Applies only portable asset records. Encounter and translation records remain
 * structured project data until a verified game/revision-specific adapter exists.
 */
export function applyPortableAssets(inputRom, project) {
  const errors = validateModProject(project);
  if (errors.length) throw new Error(errors.join("\n"));
  const entries = parseNdsFileTable(inputRom);
  let output = inputRom instanceof Uint8Array ? inputRom.slice() : new Uint8Array(inputRom);
  const applied = [];
  for (const asset of project.assets) {
    const targetPath = asset.targetPaths?.[getGameFamily(output)] || asset.path;
    const entry = entries.find((candidate) => candidate.path === targetPath);
    if (!entry) throw new Error("Zieldatei nicht gefunden: " + targetPath + ". Lege für diese ROM eine targetPaths-Zuordnung an.");
    let replacement = base64ToBytes(asset.data);
    if (asset.memberId !== null && asset.memberId !== undefined) {
      const currentBytes = output.subarray(entry.start, entry.end);
      const members = parseNarcArchive(currentBytes);
      if (!members.some((member) => member.id === asset.memberId)) {
        throw new Error("NARC-Mitglied " + asset.memberId + " fehlt in " + targetPath + ".");
      }
      replacement = replaceNarcMember(currentBytes, asset.memberId, replacement);
    }
    output = replaceNdsFile(output, entry, replacement);
    applied.push({ path: targetPath, memberId: asset.memberId ?? null });
  }
  return { rom: output, applied };
}

export function getGameFamily(rom) {
  if (!rom || rom.length < 0x10) return "unknown";
  const code = String.fromCharCode(...rom.subarray(0x0c, 0x10));
  const prefix = code.slice(0, 3);
  const families = { ADA: "diamond", APA: "pearl", CPU: "platinum", IPK: "heartgold", IPG: "soulsilver" };
  return families[prefix] || "unknown";
}
