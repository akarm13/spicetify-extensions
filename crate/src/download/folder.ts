/**
 * A downloads folder the user picks, remembered across restarts.
 *
 * The File System Access API is the only way to write to a chosen path from inside the client - there
 * is no filesystem beyond it. The directory handle is structured-cloneable, so it survives in
 * IndexedDB; the *permission* to write to it does not, and has to be re-confirmed, which needs a user
 * gesture. Everything here is therefore defensive: any failure falls back to the browser route
 * rather than losing the download.
 */

const DB_NAME = 'crate-downloads';
const STORE = 'handles';
const KEY = 'folder';

export function folderPickerSupported() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(mode, run) {
  const db: any = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Opens the picker and remembers what was chosen. Must be called from a user gesture. */
export async function chooseFolder() {
  const handle = await window.showDirectoryPicker({ mode: 'readwrite', id: 'crate-downloads' });
  await withStore('readwrite', (store) => store.put(handle, KEY));
  return handle;
}

export async function loadFolder() {
  try {
    return (await withStore('readonly', (store) => store.get(KEY))) ?? null;
  } catch {
    return null;
  }
}

export async function forgetFolder() {
  try {
    await withStore('readwrite', (store) => store.delete(KEY));
  } catch {
    // Nothing to forget.
  }
}

/**
 * Inspect the current readwrite permission state of a saved directory handle without prompting.
 * Returns `'granted' | 'prompt' | 'denied' | 'stale'`.
 */
export async function getFolderPermission(handle) {
  if (!handle || typeof handle.queryPermission !== 'function') return 'stale';
  try {
    const state = await handle.queryPermission({ mode: 'readwrite' });
    if (state === 'granted' || state === 'prompt' || state === 'denied') return state;
    return 'stale';
  } catch {
    return 'stale';
  }
}

/**
 * Whether we may write. `request` needs a user gesture, so it is only attempted from a click.
 */
export async function ensureWritable(handle, { request = false }: any = {}) {
  if (!handle) return false;
  const options = { mode: 'readwrite' };
  try {
    if ((await handle.queryPermission?.(options)) === 'granted') return true;
    if (!request) return false;
    return (await handle.requestPermission?.(options)) === 'granted';
  } catch {
    return false;
  }
}

/** True when `name` already exists inside `handle`, false on NotFoundError or any access error. */
export async function hasFileInFolder(handle, name) {
  if (!handle || !name || typeof handle.getFileHandle !== 'function') return false;
  try {
    await handle.getFileHandle(name, { create: false });
    return true;
  } catch {
    return false;
  }
}

/** Write one file into the chosen directory, creating it if needed. */
export async function writeIntoFolder(handle, name, blob) {
  const fileHandle = await handle.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    await writable.abort?.().catch(() => {});
    throw error;
  }
}
