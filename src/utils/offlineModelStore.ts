/**
 * Offline Vosk acoustic model local storage (IndexedDB + Electron resources).
 * Keeps user-imported `.tar.gz` speech models 100% local and available offline.
 */

const DB_NAME = 'cueglass_vosk_models_v1';
const STORE_NAME = 'models';
const ACTIVE_KEY = 'active_vosk_model';

export interface StoredVoskModelMeta {
  name: string;
  sizeBytes: number;
  savedAt: number;
  source: 'bundled' | 'indexeddb';
}

interface StoredRecord {
  key: string;
  name: string;
  sizeBytes: number;
  savedAt: number;
  blob: Blob;
}

function openModelDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open DB'));
  });
}

export async function saveOfflineVoskModelFile(
  file: File
): Promise<StoredVoskModelMeta> {
  const db = await openModelDb();
  const record: StoredRecord = {
    key: ACTIVE_KEY,
    name: file.name,
    sizeBytes: file.size,
    savedAt: Date.now(),
    blob: file,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store model'));
  });
  db.close();

  return {
    name: record.name,
    sizeBytes: record.sizeBytes,
    savedAt: record.savedAt,
    source: 'indexeddb',
  };
}

export async function clearOfflineVoskModel(): Promise<void> {
  try {
    const db = await openModelDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(ACTIVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage clear errors
  }
}

export async function getOfflineVoskModelMeta(): Promise<StoredVoskModelMeta | null> {
  if (typeof window !== 'undefined' && window.cueglassDesktop) {
    try {
      const bundledUrl = await window.cueglassDesktop.getBundledVoskModelUrl();
      if (bundledUrl) {
        const name = decodeURIComponent(bundledUrl.split('/').pop() || 'Bundled Vosk Model');
        return {
          name,
          sizeBytes: 0,
          savedAt: Date.now(),
          source: 'bundled',
        };
      }
    } catch {
      // Fall through to IndexedDB check
    }
  }

  try {
    const db = await openModelDb();
    const rec = await new Promise<StoredRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => resolve(req.result as StoredRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!rec) return null;
    return {
      name: rec.name,
      sizeBytes: rec.sizeBytes,
      savedAt: rec.savedAt,
      source: 'indexeddb',
    };
  } catch {
    return null;
  }
}

export interface ResolvedVoskModel {
  url: string;
  label: string;
  revoke: () => void;
}

export async function resolveOfflineVoskModel(): Promise<ResolvedVoskModel | null> {
  // 1. Prefer bundled model shipped inside Electron resources/models or userData/models
  if (typeof window !== 'undefined' && window.cueglassDesktop) {
    try {
      const bundledUrl = await window.cueglassDesktop.getBundledVoskModelUrl();
      if (bundledUrl) {
        const label = decodeURIComponent(
          bundledUrl.split('/').pop() || 'Bundled Offline Model'
        );
        return {
          url: bundledUrl,
          label,
          revoke: () => undefined,
        };
      }
    } catch {
      // Fall through
    }
  }

  // 2. Fallback to locally imported model stored in IndexedDB
  try {
    const db = await openModelDb();
    const rec = await new Promise<StoredRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
      req.onsuccess = () => resolve(req.result as StoredRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (!rec || !rec.blob) return null;
    const objectUrl = URL.createObjectURL(rec.blob);
    return {
      url: objectUrl,
      label: rec.name,
      revoke: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    return null;
  }
}
