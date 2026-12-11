// The player's own game folder as a source of files. Everything is read on this computer and stays
// in memory: no file of the game is copied, stored or sent.
import { CUSTOM_IDS } from '../../data/custom.js';
import { forget, keep, recall } from '../../keep.js';

const PROBE = 'CARS/240SX/GEOMETRY.BIN';

/** A folder chosen with showDirectoryPicker. */
function handleReader(root) {
  const child = async (folder, name, kind) => {
    const get = kind === 'file' ? 'getFileHandle' : 'getDirectoryHandle';
    try {
      return await folder[get](name);
    } catch (error) {
      // The game's own spelling of names differs from install to install.
      for await (const [found, handle] of folder.entries()) if (handle.kind === kind && found.toLowerCase() === name.toLowerCase()) return handle;
      throw error;
    }
  };
  return async (path) => {
    const names = path.split('/');
    let folder = root;
    for (const name of names.slice(0, -1)) folder = await child(folder, name, 'directory');
    const file = await (await child(folder, names.at(-1), 'file')).getFile();
    return new Uint8Array(await file.arrayBuffer());
  };
}

/** The files of an <input webkitdirectory>. */
function listReader(files) {
  const byPath = new Map();
  for (const file of files) byPath.set(file.webkitRelativePath.split('/').slice(1).join('/').toLowerCase(), file);
  return async (path) => {
    const file = byPath.get(path.toLowerCase());
    if (!file) throw new Error(`${path} is missing`);
    return new Uint8Array(await file.arrayBuffer());
  };
}

const CUSTOM_FILE = new RegExp(`^CARS/(${CUSTOM_IDS.join('|')})/([^/]+)$`, 'i');
const VINYL_PACK = /^VINYLPACKS\/CARS\/([A-Z0-9]+)\/VINYLS\.BIN$/i;

/**
 * The custom cars of nfsu2.xyz are not part of any game folder: their model files sit beside the page, in mods/<car>/
 * (with the owner's permission, see THIRD-PARTY.md). So do its vinyl packs with the Underground 1 vinyls, in
 * mods/VINYLPACKS/<car>/VINYLS.BIN. They are read from there, the other files from the player's folder.
 */
function withMods(read) {
  return async (path) => {
    const custom = CUSTOM_FILE.exec(path);
    const pack = VINYL_PACK.exec(path);
    if ((!custom && !pack) || typeof document === 'undefined' || !/^https?:/.test(document.baseURI)) return read(path);
    const file = custom ? `mods/${custom[1].toUpperCase()}/${custom[2].toUpperCase()}` : `mods/VINYLPACKS/${pack[1].toUpperCase()}/VINYLS.BIN`;
    const response = await fetch(new URL(file, document.baseURI)).catch(() => null);
    // A page server may answer a missing file with the page itself (the dev server does): then read the folder.
    if (!response?.ok || response.headers.get('content-type')?.includes('text/html')) return read(path);
    return new Uint8Array(await response.arrayBuffer());
  };
}

/** Accepts the game folder or its CARS folder; throws if it is neither. */
async function gameSource(read, name) {
  for (const prefix of ['', 'CARS/']) {
    const inside = prefix ? (path) => read(path.startsWith(prefix) ? path.slice(prefix.length) : `../${path}`) : read;
    try {
      await inside(PROBE);
      const cache = new Map();
      return {
        name,
        read(path) {
          if (!cache.has(path)) cache.set(path, withMods(inside)(path).catch((error) => { cache.delete(path); throw error; }));
          return cache.get(path);
        },
      };
    } catch {
      // Try the next layout.
    }
  }
  throw new Error('not a game folder');
}

export const fromHandle = (handle) => gameSource(handleReader(handle), handle.name);
export const fromFiles = (files) => gameSource(listReader(files), files[0]?.webkitRelativePath.split('/')[0] ?? '');
/** Game files that the owner of a private installation put next to the page (`base` ends in a slash). */
export const fromServer = (base) => gameSource(async (path) => {
  const response = await fetch(base + path.split('/').map(encodeURIComponent).join('/'));
  if (!response.ok) throw new Error(`${path} is missing`);
  return new Uint8Array(await response.arrayBuffer());
}, 'Server');
export const canPickFolder =() => typeof window.showDirectoryPicker === 'function';

// The chosen folder is remembered as a handle (a permission, not a copy). Where the browser still
// grants it after a reload the folder opens by itself, otherwise it takes one click.
export const rememberFolder = (handle) => keep('game', handle);
export const recallFolder = () => recall('game');
export const forgetFolder = () => forget('game');
export const granted = async (handle) => (await handle.queryPermission?.({ mode: 'read' })) === 'granted';
