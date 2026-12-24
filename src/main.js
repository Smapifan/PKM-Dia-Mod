import { applyIps } from "./ips.js";
import { readNdsBannerInfo, patchNdsBannerTitle, createIpsDiff } from "./nds-banner.js";
import { createModProject, exportModProject, importModProject, bytesToBase64, applyPortableAssets, validateModProject } from "./mod-studio.js";
import { parseNdsFileTable, parseNarcArchive, detectAssetFormat, replaceNdsFile, replaceNarcMember } from "./nds-assets.js";
import {
  startPlayer, stopPlayer, getPlayerSave, importPlayerSave, playerIsActive,
  pausePlayer, setPlayerLayout, pressPlayerButton
} from "./player.js";
import { getStoredSave, putStoredSave } from "./save-store.js";

const el = (id) => document.getElementById(id);
let sourceRom = null;
let patchedRom = null;
let patchData = null;
let saveData = null;
let romFileName = "game.nds";
let saveFileName = "game.sav";
let currentRomKey = null;
let modProject = null;

let assetEntries = [];
let selectedAsset = null;
let selectedAssetBytes = null;
let selectedMember = null;
let selectedMemberBytes = null;
let currentNarcMembers = [];

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KiB";
  return (bytes / 1048576).toFixed(2) + " MiB";
}

function safeFilename(name, fallback = "download.bin") {
  return (name || fallback).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || fallback;
}

function download(data, name, type = "application/octet-stream") {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeFilename(name);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function showStatus(id, message, isError = false) {
  const node = el(id);
  node.textContent = message;
  node.classList.toggle("error-text", isError);
}

function gameCode(bytes) {
  if (!bytes || bytes.length < 0x10) return "—";
  return String.fromCharCode(...bytes.subarray(0x0c, 0x10)).replace(/[^\x20-\x7e]/g, "?");
}

async function makeRomKey(bytes) {
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  let hash = 2166136261;
  const stride = Math.max(1, Math.floor(bytes.length / 200000));
  for (let i = 0; i < bytes.length; i += stride) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return "sample-" + (hash >>> 0).toString(16) + "-" + bytes.length;
}

function updatePatcherButtons() {
  el("applyBtn").disabled = !sourceRom || !patchData;
  el("setBannerTitleBtn").disabled = !sourceRom;
  el("exportRomBtn").disabled = !patchedRom;
  el("startPlayerBtn").disabled = !sourceRom || playerIsActive();
  el("indexAssetsBtn").disabled = !sourceRom;
  el("addSelectedAssetBtn").disabled = !modProject || !selectedAssetBytes;
  el("applyModAssetsBtn").disabled = !modProject || !sourceRom || !modProject.assets.length;
  el("exportModBtn").disabled = !modProject;
  el("saveStructuredDataBtn").disabled = !modProject;
  el("exportModIpsBtn").disabled = !sourceRom || !patchedRom;
}

function updateSaveInfo(message = null) {
  if (!saveData) {
    el("saveInfo").textContent = message || "Kein Spielstand geladen.";
    el("saveInfo").classList.add("muted");
    el("exportSaveBtn").disabled = !playerIsActive();
    el("clearSaveBtn").disabled = true;
    return;
  }
  el("saveInfo").textContent = saveFileName + " · " + formatBytes(saveData.byteLength);
  el("saveInfo").classList.remove("muted");
  el("exportSaveBtn").disabled = false;
  el("clearSaveBtn").disabled = false;
}

function updatePlayerButtons(active) {
  el("startPlayerBtn").disabled = !sourceRom || active;
  el("pausePlayerBtn").disabled = !active;
  el("stopPlayerBtn").disabled = !active;
  el("exportPlayerSaveBtn").disabled = !active;
  el("pausePlayerBtn").textContent = "Pausieren";
  if (!active) {
    el("playerOverlay").hidden = false;
    el("playerOverlay").innerHTML = "<strong>Player bereit</strong><span>Lade eine ROM im Patcher und drücke auf „Spiel starten“.</span>";
  } else {
    el("playerOverlay").hidden = true;
  }
  updatePatcherButtons();
  updateSaveInfo();
}

el("romFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const hadPreviousRom = !!sourceRom;
    if (playerIsActive()) {
      const latest = await stopPlayer();
      if (latest?.length && currentRomKey) await putStoredSave(currentRomKey, latest).catch(() => {});
    }
    if (hadPreviousRom) {
      saveData = null;
      saveFileName = "game.sav";
      el("saveFile").value = "";
    }
    currentRomKey = null;
    updateSaveInfo();
    updatePlayerButtons(false);
    sourceRom = new Uint8Array(await file.arrayBuffer());
    patchedRom = null;
    romFileName = safeFilename(file.name, "game.nds");
    const isHeaderSized = sourceRom.length >= 0x200;
    el("romInfo").textContent = file.name + " · " + formatBytes(file.size) + " · Game Code: " + gameCode(sourceRom);
    el("romInfo").classList.remove("muted");
    showStatus("patchStatus",
      isHeaderSized ? "ROM lokal geladen. Wähle einen dazu passenden IPS-Patch." :
      "Datei ist ungewöhnlich klein für eine DS-ROM. Sie eignet sich eventuell nur zum Testen des Patchers.",
      !isHeaderSized);
    el("exportRomBtn").disabled = true;
    assetEntries = [];
    selectedAsset = null;
    selectedAssetBytes = null;
    selectedMember = null;
    selectedMemberBytes = null;
    el("replaceAssetBtn").disabled = true;
    el("assetList").replaceChildren();
    el("assetInfo").textContent = "ROM geladen. Drücke auf „ROM-Dateisystem einlesen“.";
    el("assetInfo").classList.remove("muted");
    updatePatcherButtons();
  } catch (error) {
    showStatus("patchStatus", "ROM konnte nicht gelesen werden: " + error.message, true);
  }
});

el("setBannerTitleBtn").addEventListener("click", () => {
  if (!sourceRom) return;
  try {
    const title = el("bannerTitleInput").value;
    const info = readNdsBannerInfo(sourceRom);
    if (!info.available) throw new Error(info.reason);
    patchedRom = patchNdsBannerTitle(patchedRom || sourceRom, title);
    const patch = createIpsDiff(sourceRom, patchedRom);
    el("exportBannerIpsBtn").disabled = false;
    el("bannerTitleInfo").textContent = "Banner v" + info.version + " bei 0x" + info.offset.toString(16) +
      " geändert. Alle 6 Sprachfelder und beide Prüfsummen wurden aktualisiert. IPS-Größe: " + formatBytes(patch.length) + ".";
    el("bannerTitleInfo").classList.remove("error-text");
    el("exportRomBtn").disabled = false;
    el("exportBannerIpsBtn").onclick = () => download(patch, "POKEMON-DARK-banner-title.ips");
    showStatus("patchStatus", "Titel geändert. Starte die gepatchte ROM im MelonDS-Player zum Testen oder exportiere ROM/IPS.");
    updatePatcherButtons();
  } catch (error) {
    el("bannerTitleInfo").textContent = "Titel konnte nicht geändert werden: " + error.message;
    el("bannerTitleInfo").classList.add("error-text");
  }
});

el("patchFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  patchData = new Uint8Array(await file.arrayBuffer());
  el("patchInfo").textContent = file.name + " · " + formatBytes(file.size);
  el("patchInfo").classList.remove("muted");
  patchedRom = null;
  updatePatcherButtons();
  showStatus("patchStatus", "Patch geladen. Prüfe vor dem Anwenden, ob er für genau diese ROM-Version gedacht ist.");
});

el("applyBtn").addEventListener("click", () => {
  if (!sourceRom || !patchData) return;
  try {
    patchedRom = applyIps(sourceRom, patchData);
    assetEntries = [];
    selectedAsset = null;
    selectedAssetBytes = null;
    selectedMember = null;
    selectedMemberBytes = null;
    el("assetList").replaceChildren();
    el("exportAssetBtn").disabled = true;
    el("replaceAssetBtn").disabled = true;
    el("assetInfo").textContent = "Patch angewendet. Lies das ROM-Dateisystem erneut ein, um die gepatchten Assets zu durchsuchen.";
    el("assetInfo").classList.remove("error-text");
    el("exportRomBtn").disabled = false;
    showStatus("patchStatus", "IPS-Patch erfolgreich angewendet. Die Basis-ROM blieb unverändert. Die gepatchte ROM kann jetzt exportiert oder im Player gestartet werden.");
    updatePatcherButtons();
  } catch (error) {
    patchedRom = null;
    updatePatcherButtons();
    showStatus("patchStatus", "Patch fehlgeschlagen: " + error.message, true);
  }
});

el("exportBannerIpsBtn").disabled = true;

el("exportRomBtn").addEventListener("click", () => {
  if (patchedRom) download(patchedRom, romFileName.replace(/\.(nds|srl)$/i, "") + "_patched.nds");
});

el("saveFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    saveData = new Uint8Array(await file.arrayBuffer());
    saveFileName = safeFilename(file.name, "game.sav");
    if (playerIsActive()) {
      await importPlayerSave(saveData);
      if (currentRomKey) await putStoredSave(currentRomKey, saveData);
      showStatus("saveStatus", "Spielstand in den laufenden Player importiert. Das Spiel wurde mit diesem Save neu initialisiert.");
    } else {
      showStatus("saveStatus", "Spielstand importiert. Er wird beim nächsten Start an den Player übergeben.");
    }
    updateSaveInfo();
  } catch (error) {
    showStatus("saveStatus", "Spielstand konnte nicht geladen werden: " + error.message, true);
  }
});

el("clearSaveBtn").addEventListener("click", () => {
  saveData = null;
  saveFileName = "game.sav";
  el("saveFile").value = "";
  updateSaveInfo("Importierter Save entfernt. Ein bereits laufendes Spiel behält seinen aktuell geladenen Save.");
  showStatus("saveStatus", "Importierter Datei-Save entfernt. Der laufende Player wurde nicht verändert.");
});

async function exportCurrentSave() {
  try {
    const bytes = playerIsActive() ? await getPlayerSave() : saveData;
    if (!bytes || bytes.length === 0) {
      showStatus("saveStatus", "Für diese ROM ist aktuell kein exportierbarer Spielstand vorhanden.", true);
      return;
    }
    saveData = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    updateSaveInfo();
    const name = saveFileName.toLowerCase().endsWith(".sav")
      ? saveFileName : romFileName.replace(/\.(nds|srl)$/i, "") + ".sav";
    download(saveData, name);
    showStatus("saveStatus", "Aktueller Spielstand wurde als Datei exportiert.");
  } catch (error) {
    showStatus("saveStatus", "Save-Export fehlgeschlagen: " + error.message, true);
  }
}

el("exportSaveBtn").addEventListener("click", exportCurrentSave);
el("exportPlayerSaveBtn").addEventListener("click", exportCurrentSave);

el("startPlayerBtn").addEventListener("click", async () => {
  const rom = el("playPatched").checked && patchedRom ? patchedRom : sourceRom;
  if (!rom) return;
  el("startPlayerBtn").disabled = true;
  showStatus("playerStatus", "Emulator wird vorbereitet …");
  try {
    const romKey = await makeRomKey(rom);
    currentRomKey = romKey;
    let initialSave = saveData;
    if (!initialSave) {
      try { initialSave = await getStoredSave(romKey); }
      catch (error) { console.warn("Local save lookup failed", error); }
    }
    const info = await startPlayer(rom, initialSave, el("dsCanvas"), {
      onError: (error) => showStatus("playerStatus", "Emulator-Fehler: " + error.message, true),
      onSave: async (bytes) => {
        saveData = bytes;
        saveFileName = romFileName.replace(/\.(nds|srl)$/i, "") + ".sav";
        try {
          await putStoredSave(romKey, bytes);
          showStatus("saveStatus", "Spielstand wurde automatisch lokal im Browser gesichert.");
        } catch (error) {
          showStatus("saveStatus", "Automatische lokale Sicherung fehlgeschlagen: " + error.message, true);
        }
        updateSaveInfo();
      }
    });
    setPlayerLayout(el("playerLayout").value);
    if (initialSave) {
      saveData = initialSave instanceof Uint8Array ? initialSave : new Uint8Array(initialSave);
      saveFileName = romFileName.replace(/\.(nds|srl)$/i, "") + ".sav";
      await putStoredSave(romKey, saveData).catch(() => {});
      updateSaveInfo();
    }
    showStatus("playerStatus", "Spiel läuft: " + (info.title || romFileName) +
      " · Code " + info.code + " · Save-Typ: " + (info.saveType || "automatisch erkannt"));
    el("playerOverlay").hidden = true;
    updatePlayerButtons(true);
  } catch (error) {
    showStatus("playerStatus", "Player konnte nicht starten: " + error.message, true);
    el("startPlayerBtn").disabled = !sourceRom;
  }
});

el("pausePlayerBtn").addEventListener("click", () => {
  const paused = pausePlayer();
  el("pausePlayerBtn").textContent = paused ? "Fortsetzen" : "Pausieren";
  showStatus("playerStatus", paused ? "Spiel pausiert." : "Spiel fortgesetzt.");
});

el("stopPlayerBtn").addEventListener("click", async () => {
  try {
    const latest = await stopPlayer();
    if (latest?.length) {
      saveData = latest;
      if (currentRomKey) await putStoredSave(currentRomKey, latest).catch(() => {});
      updateSaveInfo();
    }
    updatePlayerButtons(false);
    showStatus("playerStatus", "Player gestoppt. Der letzte erkannte Spielstand bleibt lokal gespeichert.");
  } catch (error) {
    showStatus("playerStatus", "Player konnte nicht sauber beendet werden: " + error.message, true);
  }
});

el("playerLayout").addEventListener("change", (event) => {
  try { setPlayerLayout(event.target.value); }
  catch (error) { showStatus("playerStatus", "Bildschirmanordnung konnte nicht geändert werden: " + error.message, true); }
});

document.querySelectorAll("[data-button]").forEach((button) => {
  const name = button.dataset.button;
  const release = () => pressPlayerButton(name, false);
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    try { button.setPointerCapture(event.pointerId); } catch {}
    pressPlayerButton(name, true);
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
  button.addEventListener("contextmenu", (event) => event.preventDefault());
});

function selectedRomForAssets() {
  return patchedRom || sourceRom;
}

function renderAssetList() {
  const container = el("assetList");
  container.replaceChildren();
  const search = el("assetSearch").value.trim().toLowerCase();
  const filtered = assetEntries.filter((entry) => entry.path.toLowerCase().includes(search));
  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "small muted";
    empty.textContent = search ? "Keine passenden Dateien gefunden." : "Keine Dateien in der Tabelle gefunden.";
    container.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const entry of filtered.slice(0, 800)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "asset-entry";
    button.textContent = entry.path + "  ·  " + formatBytes(entry.size);
    button.title = "FAT ID " + entry.id + " · Offset 0x" + entry.start.toString(16);
    button.addEventListener("click", () => selectAsset(entry));
    fragment.append(button);
  }
  container.append(fragment);
  if (filtered.length > 800) {
    const note = document.createElement("p");
    note.className = "small muted";
    note.textContent = "Anzeige auf 800 Treffer begrenzt. Suche genauer, um weitere Einträge zu finden.";
    container.append(note);
  }
}

function renderNarcMembers() {
  const container = el("archiveList");
  container.replaceChildren();
  if (!currentNarcMembers.length) {
    const empty = document.createElement("p");
    empty.className = "small muted";
    empty.textContent = "Dieses Archiv enthält keine lesbaren Mitglieder.";
    container.append(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const member of currentNarcMembers) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "asset-entry";
    button.textContent = member.name + "  ·  " + formatBytes(member.size);
    button.addEventListener("click", () => {
      selectedMember = member;
      selectedMemberBytes = selectedAssetBytes.subarray(member.start, member.end);
      el("archiveInfo").textContent = member.name + " · " +
        detectAssetFormat(selectedMemberBytes) + " · " + formatBytes(member.size);
      el("exportAssetBtn").disabled = false;
      el("replaceAssetBtn").disabled = false;
      updatePatcherButtons();
    });
    fragment.append(button);
  }
  container.append(fragment);
}

function selectAsset(entry) {
  selectedAsset = entry;
  selectedMember = null;
  selectedMemberBytes = null;
  const rom = selectedRomForAssets();
  selectedAssetBytes = rom.subarray(entry.start, entry.end);
  currentNarcMembers = [];
  el("archiveList").replaceChildren();
  el("archiveInfo").textContent = "Wähle ein Mitglied aus dem Archiv.";
  el("exportAssetBtn").disabled = false;
  el("replaceAssetBtn").disabled = false;
  updatePatcherButtons();

  const format = detectAssetFormat(selectedAssetBytes);
  el("assetInfo").textContent = entry.path + " · " + format + " · " +
    formatBytes(entry.size) + " · FAT ID " + entry.id;

  if (format.startsWith("NARC")) {
    try {
      currentNarcMembers = parseNarcArchive(selectedAssetBytes);
      el("archiveInfo").textContent = currentNarcMembers.length + " Dateien im NARC-Archiv.";
      renderNarcMembers();
    } catch (error) {
      el("archiveInfo").textContent = "NARC konnte nicht geöffnet werden: " + error.message;
    }
  }
}

el("indexAssetsBtn").addEventListener("click", () => {
  const rom = selectedRomForAssets();
  if (!rom) return;
  try {
    assetEntries = parseNdsFileTable(rom);
    selectedAsset = null;
    selectedAssetBytes = null;
    selectedMember = null;
    selectedMemberBytes = null;
    el("assetInfo").textContent = assetEntries.length + " Dateien gefunden. Quelle: " +
      (patchedRom ? "gepatchte ROM" : "Basis-ROM") + ".";
    el("assetInfo").classList.remove("muted", "error-text");
    el("exportAssetBtn").disabled = true;
    el("replaceAssetBtn").disabled = true;
    renderAssetList();
  } catch (error) {
    el("assetInfo").textContent = "Dateisystem konnte nicht gelesen werden: " + error.message;
    el("archiveInfo").textContent = "Prüfe, ob die Datei eine unverschlüsselte Nintendo-DS-ROM ist.";
    el("assetInfo").classList.add("error-text");
  }
});

el("assetSearch").addEventListener("input", renderAssetList);

el("replaceAssetBtn").addEventListener("click", () => {
  if (!selectedAsset) return;
  el("assetReplacementFile").click();
});

el("assetReplacementFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file || !selectedAsset) return;
  try {
    const replacementBytes = new Uint8Array(await file.arrayBuffer());
    const previousId = selectedAsset.id;
    const currentRom = selectedRomForAssets();
    let fileBytes = replacementBytes;

    if (selectedMember) {
      fileBytes = replaceNarcMember(selectedAssetBytes, selectedMember.id, replacementBytes);
    }

    const updatedRom = replaceNdsFile(currentRom, selectedAsset, fileBytes);
    patchedRom = updatedRom;
    assetEntries = parseNdsFileTable(patchedRom);
    selectedAsset = null;
    selectedAssetBytes = null;
    selectedMember = null;
    selectedMemberBytes = null;
    currentNarcMembers = [];
    el("exportAssetBtn").disabled = true;
    el("replaceAssetBtn").disabled = true;
    el("archiveList").replaceChildren();
    el("archiveInfo").textContent = "Datei ersetzt. Wähle erneut ein Archiv-Mitglied.";
    el("assetInfo").textContent =
      file.name + " wurde in die ROM übernommen. Die geänderte ROM ist noch nicht exportiert.";
    el("assetInfo").classList.remove("muted", "error-text");
    renderAssetList();

    const freshEntry = assetEntries.find((entry) => entry.id === previousId);
    if (freshEntry) selectAsset(freshEntry);
    updatePatcherButtons();
    showStatus(
      "patchStatus",
      "Asset ersetzt. Die Original-ROM blieb unverändert. Exportiere die gepatchte ROM, um die Änderung zu behalten."
    );
  } catch (error) {
    el("assetInfo").textContent = "Asset konnte nicht ersetzt werden: " + error.message;
    el("assetInfo").classList.add("error-text");
  } finally {
    event.target.value = "";
  }
});


el("exportAssetBtn").addEventListener("click", () => {
  if (selectedMemberBytes) {
    download(selectedMemberBytes, selectedMember?.name || "narc_member.bin");
  } else if (selectedAssetBytes && selectedAsset) {
    download(selectedAssetBytes, selectedAsset.path.split("/").pop() || "rom_asset.bin");
  }
});


function refreshModPreview() {
  if (!modProject) return;
  el("modPreview").textContent = JSON.stringify({
    mod: modProject.mod,
    compatibility: modProject.compatibility,
    assets: modProject.assets.map(({ path, memberId, format, size, targetPaths }) => ({ path, memberId, format, size, targetPaths })),
    encounters: modProject.encounters,
    translations: modProject.translations
  }, null, 2);
  el("modStatus").textContent = modProject.mod.name + " · " + modProject.assets.length +
    " Assets · " + modProject.encounters.length + " Encounter-Datensätze · " +
    modProject.translations.length + " Übersetzungen.";
  el("modStatus").classList.remove("error-text");
  updatePatcherButtons();
}

function createOrUpdateMod() {
  const metadata = {
    id: el("modId").value.trim(),
    name: el("modName").value.trim(),
    version: el("modVersion").value.trim(),
    author: el("modAuthor").value.trim(),
    baseGameCode: sourceRom ? gameCode(sourceRom) : ""
  };
  if (modProject) modProject.mod = { ...metadata };
  else modProject = createModProject(metadata);
  const errors = validateModProject(modProject);
  if (errors.length) throw new Error(errors.join("\\n"));
  refreshModPreview();
}

el("createModBtn").addEventListener("click", () => {
  try { createOrUpdateMod(); }
  catch (error) { el("modStatus").textContent = error.message; el("modStatus").classList.add("error-text"); }
});

el("addSelectedAssetBtn").addEventListener("click", () => {
  if (!modProject || !selectedAsset || !selectedAssetBytes) return;
  try {
    const data = selectedMemberBytes || selectedAssetBytes;
    const record = {
      path: selectedAsset.path,
      memberId: selectedMember ? selectedMember.id : null,
      name: selectedMember?.name || selectedAsset.path.split("/").pop(),
      format: detectAssetFormat(data),
      size: data.length,
      data: bytesToBase64(data),
      targetPaths: {}
    };
    const existing = modProject.assets.findIndex((asset) =>
      asset.path === record.path && asset.memberId === record.memberId);
    if (existing >= 0) modProject.assets[existing] = record;
    else modProject.assets.push(record);
    refreshModPreview();
  } catch (error) {
    el("modStatus").textContent = "Asset konnte nicht übernommen werden: " + error.message;
    el("modStatus").classList.add("error-text");
  }
});

el("saveStructuredDataBtn").addEventListener("click", () => {
  if (!modProject) return;
  try {
    const encounters = JSON.parse(el("encounterEditor").value || "[]");
    const translations = JSON.parse(el("translationEditor").value || "[]");
    if (!Array.isArray(encounters) || !Array.isArray(translations)) throw new Error("Beide Felder müssen JSON-Listen sein.");
    modProject.encounters = encounters;
    modProject.translations = translations;
    const errors = validateModProject(modProject);
    if (errors.length) throw new Error(errors.join("\\n"));
    refreshModPreview();
  } catch (error) {
    el("modStatus").textContent = "Strukturierte Daten ungültig: " + error.message;
    el("modStatus").classList.add("error-text");
  }
});

el("exportModBtn").addEventListener("click", () => {
  if (!modProject) return;
  try {
    const json = exportModProject(modProject);
    download(new TextEncoder().encode(json), safeFilename(modProject.mod.id, "mod") + ".pkmmod", "application/json");
  } catch (error) {
    el("modStatus").textContent = "Export fehlgeschlagen: " + error.message;
    el("modStatus").classList.add("error-text");
  }
});

el("importModFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    modProject = importModProject(await file.text());
    el("modId").value = modProject.mod.id;
    el("modName").value = modProject.mod.name;
    el("modVersion").value = modProject.mod.version;
    el("modAuthor").value = modProject.mod.author;
    el("encounterEditor").value = JSON.stringify(modProject.encounters, null, 2);
    el("translationEditor").value = JSON.stringify(modProject.translations, null, 2);
    refreshModPreview();
  } catch (error) {
    el("modStatus").textContent = "Import fehlgeschlagen: " + error.message;
    el("modStatus").classList.add("error-text");
  } finally { event.target.value = ""; }
});

el("applyModAssetsBtn").addEventListener("click", () => {
  if (!modProject || !sourceRom) return;
  try {
    const base = patchedRom || sourceRom;
    const result = applyPortableAssets(base, modProject);
    patchedRom = result.rom;
    assetEntries = [];
    selectedAsset = null;
    selectedAssetBytes = null;
    selectedMember = null;
    selectedMemberBytes = null;
    updatePatcherButtons();
    el("modStatus").textContent = result.applied.length + " Asset-Änderungen angewendet. Exportiere die ROM oder erstelle einen IPS-Patch.";
    showStatus("patchStatus", "Mod-Assets wurden auf die aktuell geladene ROM angewendet.");
  } catch (error) {
    el("modStatus").textContent = "Mod konnte nicht angewendet werden: " + error.message;
    el("modStatus").classList.add("error-text");
  }
});

el("exportModIpsBtn").addEventListener("click", () => {
  if (!sourceRom || !patchedRom) return;
  try {
    const patch = createIpsDiff(sourceRom, patchedRom);
    download(patch, safeFilename(modProject?.mod?.id || "gen4-mod") + ".ips");
  } catch (error) {
    el("modStatus").textContent = "IPS-Export fehlgeschlagen: " + error.message;
    el("modStatus").classList.add("error-text");
  }
});

updatePatcherButtons();
updatePlayerButtons(false);
