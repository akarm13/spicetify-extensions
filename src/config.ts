/**
 * Diaton settings.
 *
 * One flat object, one storage key. Field names describe the concept rather than the widget, so the
 * settings dialog and the renderer both read the same names without a translation layer.
 */

const STORAGE_KEY = 'crate-config';

export const DEFAULTS = {
  // Column
  playlist: true,
  separateColumn: true,
  // Fits the widest key and tempo pair, "C♯m (12A)" with "176 BPM", without truncating either.
  columnWidth: 170,

  // Now playing
  nowPlaying: true,
  nowPlayingLeft: false,

  // Recommendations
  recommendations: true,

  // Fields
  key: true,
  camelot: true,
  bpm: true,
  popularity: false,
  year: false,
  energy: false,
  danceability: false,
  acousticness: false,
  instrumentalness: false,
  liveness: false,
  loudness: false,
  speechiness: false,
  valence: false,
  timeSignature: false,

  // Behaviour
  keyPopover: true,
  chipStyle: 'filled',
  hideWithMixing: true,
  keyConfidence: true,
  pitchWindow: 6,

  // Downloads
  endpoint: '',
  token: '',
  downloadFormat: 'flac',
  saveToDevice: true,
  openInBrowser: true,
};

export const COLUMN_WIDTH_MIN = 80;
export const COLUMN_WIDTH_MAX = 400;

export const DOWNLOAD_FORMATS = [
  {
    value: 'flac',
    label: 'FLAC (Hi-Res / Max)',
    shortLabel: 'FLAC',
    ext: 'flac',
    needsFfmpeg: false,
    hint: 'Best lossless quality (up to 24-bit). Largest files; no ffmpeg needed.',
  },
  {
    value: 'flac16',
    label: 'FLAC (16-bit CD)',
    shortLabel: 'FLAC 16-bit',
    ext: 'flac',
    needsFfmpeg: false,
    hint: '16-bit/44.1 kHz CD-quality lossless. Smaller than Hi-Res; no ffmpeg needed.',
  },
  {
    value: 'aiff',
    label: 'AIFF (16-bit CDJ)',
    shortLabel: 'AIFF',
    ext: 'aiff',
    needsFfmpeg: true,
    hint: '16-bit/44.1 kHz AIFF for Pioneer/Rekordbox CDJs. Needs ffmpeg.',
  },
  {
    value: 'wav',
    label: 'WAV (16-bit PCM)',
    shortLabel: 'WAV',
    ext: 'wav',
    needsFfmpeg: true,
    hint: 'Uncompressed 16-bit/44.1 kHz WAV for DAWs and CDJs. Needs ffmpeg.',
  },
  {
    value: 'mp3',
    label: 'MP3 (320 kbps)',
    shortLabel: 'MP3',
    ext: 'mp3',
    needsFfmpeg: true,
    hint: '320 kbps MP3. Plays everywhere with compact files. Needs ffmpeg.',
  },
  {
    value: 'm4a',
    label: 'AAC / M4A (320 kbps)',
    shortLabel: 'AAC (M4A)',
    ext: 'm4a',
    needsFfmpeg: false,
    hint: '320 kbps AAC straight from Tidal. Small files; no ffmpeg needed.',
  },
] as const;

export const DOWNLOAD_FORMAT_BY_ID = Object.fromEntries(
  DOWNLOAD_FORMATS.map((fmt) => [fmt.value, fmt]),
);

const VALID_CHIP_STYLES = new Set(['filled', 'tinted', 'dot']);
const VALID_DOWNLOAD_FORMATS = new Set<string>(DOWNLOAD_FORMATS.map((fmt) => fmt.value));
const VALID_PITCH_WINDOWS = new Set([0, 3, 6, 8, 10]);

export let CONFIG = { ...DEFAULTS };

let configVersion = 1;

export function getConfigVersion() {
  return configVersion;
}

export function bumpConfigVersion() {
  configVersion += 1;
  return configVersion;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('crate-config-changed', () => {
    configVersion += 1;
  });
}

export function clampColumnWidth(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DEFAULTS.columnWidth;
  return Math.min(COLUMN_WIDTH_MAX, Math.max(COLUMN_WIDTH_MIN, n));
}

function sanitizeConfig(raw) {
  const merged = { ...DEFAULTS };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of Object.keys(DEFAULTS)) {
      if (!(key in raw)) continue;
      const expected = typeof DEFAULTS[key];
      if (expected === 'boolean') {
        if (typeof raw[key] === 'boolean') merged[key] = raw[key];
      } else if (expected === 'string') {
        if (typeof raw[key] === 'string') merged[key] = raw[key];
      } else {
        merged[key] = raw[key];
      }
    }
  }

  merged.columnWidth = clampColumnWidth(merged.columnWidth);
  merged.endpoint = String(merged.endpoint || '')
    .trim()
    .replace(/\/+$/, '');
  merged.token = String(merged.token || '').trim();
  if (!VALID_CHIP_STYLES.has(merged.chipStyle)) merged.chipStyle = DEFAULTS.chipStyle;
  if (!VALID_DOWNLOAD_FORMATS.has(merged.downloadFormat)) {
    merged.downloadFormat = DEFAULTS.downloadFormat;
  }
  if (!VALID_PITCH_WINDOWS.has(Number(merged.pitchWindow))) {
    merged.pitchWindow = DEFAULTS.pitchWindow;
  } else {
    merged.pitchWindow = Number(merged.pitchWindow);
  }
  return merged;
}

export function loadConfig() {
  let stored = null;
  try {
    stored = JSON.parse(Spicetify?.LocalStorage?.get?.(STORAGE_KEY) || 'null');
  } catch {
    stored = null;
  }
  const next = sanitizeConfig(stored);
  for (const key of Object.keys(CONFIG)) delete CONFIG[key];
  Object.assign(CONFIG, next);
  bumpConfigVersion();
  return CONFIG;
}

export function saveConfig() {
  bumpConfigVersion();
  try {
    Spicetify?.LocalStorage?.set?.(STORAGE_KEY, JSON.stringify(CONFIG));
  } catch (error) {
    console.warn('Diaton: failed to persist config', error);
  }
}

const DOWNLOAD_KEYS = ['endpoint', 'token', 'downloadFormat', 'saveToDevice', 'openInBrowser'];

/**
 * Reset settings to defaults. By default the Downloads section is kept (bridge URL and token,
 * format, where files go), so resetting the display never undoes a download setup.
 */
export function resetConfig({ keepBridge = true }: any = {}) {
  const kept = keepBridge ? Object.fromEntries(DOWNLOAD_KEYS.map((key) => [key, CONFIG[key]])) : {};
  for (const key of Object.keys(CONFIG)) delete CONFIG[key];
  Object.assign(CONFIG, DEFAULTS, kept);
  saveConfig();
  return CONFIG;
}

/**
 * True when downloads have somewhere to go: the local helper (no URL set) needs nothing here, a
 * remote bridge needs its URL and token. Whether the helper is actually running is checked live.
 */
export function isBridgeConfigured() {
  return !CONFIG.endpoint || Boolean(CONFIG.token);
}
