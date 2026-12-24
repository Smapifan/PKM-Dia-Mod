let activePlayer = null;
let detachHandlers = [];

export function playerIsActive() {
  return activePlayer !== null;
}

export function playerIsPaused() {
  return !!activePlayer?.paused;
}

export async function startPlayer(romBytes, saveBytes, canvas, callbacks = {}) {
  await stopPlayer();
  if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") {
    throw new Error("Der Browser ist noch nicht cross-origin-isolated. Öffne die Seite mit ?coi=1 über HTTPS und lade sie danach erneut.");
  }

  const module = await import("../vendor/melonds-wasm/js/melonds.js");
  const emulator = await module.MelonDS.create({
    canvas,
    threads: "auto",
    audio: true,
  });

  activePlayer = emulator;
  emulator.on("error", (error) => callbacks.onError?.(error));
  try {
    detachHandlers.push(emulator.attachKeyboard(window));
    detachHandlers.push(emulator.attachGamepad());
    detachHandlers.push(emulator.attachPointer(canvas));
    const info = await emulator.loadRom(
      romBytes instanceof Uint8Array ? romBytes : new Uint8Array(romBytes),
      { save: saveBytes ? (saveBytes instanceof Uint8Array ? saveBytes : new Uint8Array(saveBytes)) : null }
    );
    emulator.setLayout("Top/Bottom");
    emulator.onSave((bytes) => callbacks.onSave?.(bytes.slice()), 450);
    emulator.start();
    return info;
  } catch (error) {
    await stopPlayer();
    throw error;
  }
}

export async function stopPlayer() {
  const emulator = activePlayer;
  if (!emulator) return null;
  let latestSave = null;
  try {
    latestSave = await emulator.getSaveNow();
  } catch {
    // A game without a cartridge save can legitimately return no save data.
  }
  for (const detach of detachHandlers.splice(0)) {
    try { if (typeof detach === "function") detach(); } catch {}
  }
  activePlayer = null;
  await emulator.dispose();
  return latestSave;
}

export async function getPlayerSave() {
  if (!activePlayer) return null;
  const bytes = await activePlayer.getSaveNow();
  return bytes ? bytes.slice() : null;
}

export async function importPlayerSave(bytes) {
  if (!activePlayer) return false;
  await activePlayer.loadSave(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return true;
}

export function pausePlayer() {
  if (!activePlayer) return false;
  if (activePlayer.paused) activePlayer.resume();
  else activePlayer.pause();
  return activePlayer.paused;
}

export function setPlayerLayout(layout) {
  if (activePlayer) activePlayer.setLayout(layout);
}

export function pressPlayerButton(button, down) {
  if (activePlayer) activePlayer.button(button, down);
}
