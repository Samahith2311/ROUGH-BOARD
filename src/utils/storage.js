import { normalizeLoadedElements } from "./elements.js";

const STORAGE_KEY = "rough-board-scene";

export function loadScene(fallback) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      elements: normalizeLoadedElements(parsed.elements || []),
      appState: {
        ...fallback.appState,
        ...(parsed.appState || {}),
        selectedIds: []
      }
    };
  } catch {
    return fallback;
  }
}

export function saveScene(scene) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scene));
  } catch {
    // Local persistence is best effort; JSON export remains available.
  }
}
