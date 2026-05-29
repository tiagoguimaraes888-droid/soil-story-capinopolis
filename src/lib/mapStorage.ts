// IndexedDB-backed storage for map images (avoids localStorage 5MB quota).
// Stores compressed JPEG blobs and serves them through object URLs.

import type { MapImage, MapLayerType } from './zonasStorage';

const DB_NAME = 'tesa-agrozonas';
const DB_VERSION = 1;
const STORE = 'maps';

export interface StoredMap {
  id: string;
  fieldId: string;
  farmId: string;
  layerType: MapLayerType;
  name: string;
  year?: number;
  source?: string;
  unit?: string;
  notes?: string;
  createdAt: number;
  blob: Blob;
  mime: string;
  width: number;
  height: number;
  bytes: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: 'id' });
        os.createIndex('fieldId', 'fieldId', { unique: false });
        os.createIndex('farmId', 'farmId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | Promise<T>): Promise<T> {
  return openDb().then(
    db =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const result = fn(store);
        if (result instanceof Promise) {
          result.then(resolve, reject);
          t.oncomplete = () => {};
        } else {
          result.onsuccess = () => resolve(result.result);
          result.onerror = () => reject(result.error);
        }
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// ---------------- Image compression ----------------

export interface CompressOptions {
  maxDim?: number; // longest side
  quality?: number; // 0..1
  mime?: 'image/jpeg' | 'image/webp';
}

export async function compressImage(file: File, opts: CompressOptions = {}): Promise<{ blob: Blob; width: number; height: number; mime: string }> {
  const maxDim = opts.maxDim ?? 1800;
  const quality = opts.quality ?? 0.82;
  const mime = opts.mime ?? 'image/jpeg';

  const bitmap = await createImageBitmapSafe(file);
  let { width, height } = bitmap;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);

  const canvas = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
  const ctx = (canvas as HTMLCanvasElement).getContext('2d')!;
  ctx.drawImage(bitmap as unknown as CanvasImageSource, 0, 0, width, height);
  bitmap.close?.();

  let blob: Blob;
  if (canvas instanceof OffscreenCanvas) {
    blob = await canvas.convertToBlob({ type: mime, quality });
  } else {
    blob = await new Promise<Blob>((res, rej) =>
      (canvas as HTMLCanvasElement).toBlob(b => (b ? res(b) : rej(new Error('toBlob failed'))), mime, quality),
    );
  }
  return { blob, width, height, mime };
}

async function createImageBitmapSafe(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {/* fallback */}
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    return await createImageBitmap(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------- CRUD ----------------

export const mapsDb = {
  async list(): Promise<StoredMap[]> {
    return tx<StoredMap[]>('readonly', store => store.getAll() as IDBRequest<StoredMap[]>);
  },
  async create(input: Omit<StoredMap, 'id' | 'createdAt'>): Promise<StoredMap> {
    const item: StoredMap = { ...input, id: uid(), createdAt: Date.now() };
    await tx<IDBValidKey>('readwrite', store => store.put(item));
    return item;
  },
  async remove(id: string): Promise<void> {
    await tx<undefined>('readwrite', store => store.delete(id) as unknown as IDBRequest<undefined>);
  },
  async removeByField(fieldId: string): Promise<void> {
    const all = await this.list();
    await Promise.all(all.filter(m => m.fieldId === fieldId).map(m => this.remove(m.id)));
  },
  async removeByFarm(farmId: string): Promise<void> {
    const all = await this.list();
    await Promise.all(all.filter(m => m.farmId === farmId).map(m => this.remove(m.id)));
  },
  async reassignField(fromFieldId: string, toFieldId: string, toFarmId: string): Promise<number> {
    const all = await this.list();
    const targets = all.filter(m => m.fieldId === fromFieldId);
    for (const m of targets) {
      const next: StoredMap = { ...m, fieldId: toFieldId, farmId: toFarmId };
      await tx<IDBValidKey>('readwrite', store => store.put(next));
    }
    return targets.length;
  },
  async reassignFarm(fromFarmId: string, toFarmId: string): Promise<number> {
    const all = await this.list();
    const targets = all.filter(m => m.farmId === fromFarmId);
    for (const m of targets) {
      const next: StoredMap = { ...m, farmId: toFarmId };
      await tx<IDBValidKey>('readwrite', store => store.put(next));
    }
    return targets.length;
  },
};

// Convert StoredMap -> MapImage-compatible object with objectURL as dataUrl.
const urlCache = new Map<string, string>();
export function toMapImage(s: StoredMap): MapImage & { bytes: number; width: number; height: number } {
  let url = urlCache.get(s.id);
  if (!url) {
    url = URL.createObjectURL(s.blob);
    urlCache.set(s.id, url);
  }
  return {
    id: s.id,
    fieldId: s.fieldId,
    farmId: s.farmId,
    layerType: s.layerType,
    name: s.name,
    year: s.year,
    source: s.source,
    unit: s.unit,
    notes: s.notes,
    createdAt: s.createdAt,
    dataUrl: url,
    bytes: s.bytes,
    width: s.width,
    height: s.height,
  };
}

export function revokeMapUrl(id: string) {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
}

// One-time migration: move any maps previously kept in localStorage into IndexedDB.
export async function migrateLegacyMapsFromLocalStorage(): Promise<number> {
  try {
    const raw = localStorage.getItem('tesa.zonas.maps');
    if (!raw) return 0;
    const legacy = JSON.parse(raw) as Array<MapImage>;
    if (!Array.isArray(legacy) || legacy.length === 0) {
      localStorage.removeItem('tesa.zonas.maps');
      return 0;
    }
    let migrated = 0;
    for (const m of legacy) {
      try {
        if (!m.dataUrl?.startsWith('data:')) continue;
        const res = await fetch(m.dataUrl);
        const blob = await res.blob();
        await mapsDb.create({
          fieldId: m.fieldId,
          farmId: m.farmId,
          layerType: m.layerType,
          name: m.name,
          year: m.year,
          source: m.source,
          unit: m.unit,
          notes: m.notes,
          blob,
          mime: blob.type || 'image/jpeg',
          width: 0,
          height: 0,
          bytes: blob.size,
        });
        migrated++;
      } catch {/* skip */}
    }
    localStorage.removeItem('tesa.zonas.maps');
    return migrated;
  } catch {
    try { localStorage.removeItem('tesa.zonas.maps'); } catch {}
    return 0;
  }
}
