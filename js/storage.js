/* ============================================================
   NoteMap — Local Storage Persistence (Settings, Keys, Library)
   ============================================================ */

const SETTINGS_KEY = 'notemap_settings_v1';
const LIBRARY_KEY = 'notemap_library_v1';
const THEME_KEY = 'notemap_theme_v1';

export const DEFAULT_SETTINGS = {
  preferredEngine: '',
  geminiKey: '',
  geminiModel: 'gemini-3.1-flash-lite',
  groqKey: '',
  groqModel: 'openai/gpt-oss-20b',
  openrouterKey: '',
  openrouterModel: 'google/gemma-3-27b-it:free',
  customBaseUrl: 'http://localhost:11434/v1',
  customKey: '',
  customModel: 'qwen2.5:7b',
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const next = { ...loadSettings(), ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function clearApiKeys() {
  return saveSettings({
    geminiKey: '',
    groqKey: '',
    openrouterKey: '',
    customKey: '',
  });
}

export function loadTheme() {
  const t = localStorage.getItem(THEME_KEY);
  return ['light', 'paper', 'dark'].includes(t) ? t : 'light';
}

export function saveTheme(theme) {
  localStorage.setItem(THEME_KEY, theme);
}

export function loadLibrary() {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function persistLibrary(list) {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(list));
  } catch (err) {
    // If localStorage is full, prune transcripts from oldest records
    if (err.name === 'QuotaExceededError' && list.length > 1) {
      const trimmed = list.map((item, idx) =>
        idx > 4 ? { ...item, transcript: (item.transcript || []).slice(0, 40) } : item
      );
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(trimmed));
    } else {
      throw err;
    }
  }
}

export function saveHandbookToLibrary(handbook) {
  const list = loadLibrary();
  const now = new Date().toISOString();
  const record = { ...handbook, updatedAt: now, createdAt: handbook.createdAt || now };
  const idx = list.findIndex((x) => x.id === record.id);
  if (idx !== -1) {
    list[idx] = record;
  } else {
    list.unshift(record);
  }
  const capped = list.slice(0, 50);
  persistLibrary(capped);
  return capped;
}

export function deleteHandbookFromLibrary(id) {
  const next = loadLibrary().filter((x) => x.id !== id);
  persistLibrary(next);
  return next;
}

export function importLibraryJson(jsonString) {
  const parsed = JSON.parse(jsonString);
  const incoming = Array.isArray(parsed) ? parsed : [parsed];
  const valid = incoming.filter((item) => item && item.title && Array.isArray(item.sections));
  if (!valid.length) throw new Error('No valid NoteMap handbook records found in JSON file.');

  const current = loadLibrary();
  const map = new Map(current.map((item) => [item.id, item]));
  for (const item of valid) {
    const id = item.id || `nm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    map.set(id, { ...item, id });
  }
  const merged = Array.from(map.values())
    .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
    .slice(0, 60);
  persistLibrary(merged);
  return { count: valid.length, library: merged };
}
