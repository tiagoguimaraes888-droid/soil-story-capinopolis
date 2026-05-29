// Lightweight localStorage CRUD for AgroZonas (Zonas de Manejo / VRT Sementes)

export interface Farm {
  id: string;
  name: string;
  city?: string;
  state?: string;
  notes?: string;
  createdAt: number;
}

export interface Field {
  id: string;
  farmId: string;
  name: string;
  areaHa?: number;
  soilType?: string;
  notes?: string;
  createdAt: number;
}

export type MapLayerType =
  | 'produtividade'
  | 'ndvi'
  | 'ndvi_media_multianos'
  | 'evi'
  | 'ctc'
  | 'ctc_media_multianos'
  | 'ph'
  | 'v_percent'
  | 'fertilidade'
  | 'textura'
  | 'topografia'
  | 'condutividade'
  | 'outro';

export interface MapImage {
  id: string;
  fieldId: string;
  farmId: string;
  layerType: MapLayerType;
  name: string;
  year?: number;
  source?: string;
  unit?: string;
  // Base64 data URL of the imported print
  dataUrl: string;
  notes?: string;
  createdAt: number;
}

export interface ManagementZone {
  id: string;
  fieldId: string;
  name: string;
  // 3-class definition for VRT seeding (low/medium/high potential)
  basePopulation: number; // sementes/ha
  lowFactor: number;  // ex: 0.85 (–15%)
  midFactor: number;  // 1.0
  highFactor: number; // 1.15
  // qualitative driver: which layer(s) drove the zoning
  driver?: string;
  notes?: string;
  createdAt: number;
}

const K = {
  farms: 'tesa.zonas.farms',
  fields: 'tesa.zonas.fields',
  maps: 'tesa.zonas.maps',
  zones: 'tesa.zonas.zones',
};

function read<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}
function write<T>(key: string, items: T[]) {
  localStorage.setItem(key, JSON.stringify(items));
}
function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const farmsRepo = {
  list: () => read<Farm>(K.farms),
  create: (input: Omit<Farm, 'id' | 'createdAt'>) => {
    const list = read<Farm>(K.farms);
    const item: Farm = { ...input, id: uid(), createdAt: Date.now() };
    write(K.farms, [item, ...list]);
    return item;
  },
  update: (id: string, patch: Partial<Omit<Farm, 'id' | 'createdAt'>>) => {
    const list = read<Farm>(K.farms);
    const idx = list.findIndex(f => f.id === id);
    if (idx >= 0) { list[idx] = { ...list[idx], ...patch }; write(K.farms, list); }
  },
  remove: (id: string) => {
    write(K.farms, read<Farm>(K.farms).filter(f => f.id !== id));
    // cascade
    write(K.fields, read<Field>(K.fields).filter(f => f.farmId !== id));
    write(K.maps, read<MapImage>(K.maps).filter(m => m.farmId !== id));
  },
};

export const fieldsRepo = {
  list: () => read<Field>(K.fields),
  byFarm: (farmId: string) => read<Field>(K.fields).filter(f => f.farmId === farmId),
  create: (input: Omit<Field, 'id' | 'createdAt'>) => {
    const list = read<Field>(K.fields);
    const item: Field = { ...input, id: uid(), createdAt: Date.now() };
    write(K.fields, [item, ...list]);
    return item;
  },
  update: (id: string, patch: Partial<Omit<Field, 'id' | 'createdAt'>>) => {
    const list = read<Field>(K.fields);
    const idx = list.findIndex(f => f.id === id);
    if (idx >= 0) { list[idx] = { ...list[idx], ...patch }; write(K.fields, list); }
  },
  remove: (id: string) => {
    write(K.fields, read<Field>(K.fields).filter(f => f.id !== id));
    write(K.maps, read<MapImage>(K.maps).filter(m => m.fieldId !== id));
    write(K.zones, read<ManagementZone>(K.zones).filter(z => z.fieldId !== id));
  },
};

export const mapsRepo = {
  list: () => read<MapImage>(K.maps),
  byField: (fieldId: string) => read<MapImage>(K.maps).filter(m => m.fieldId === fieldId),
  create: (input: Omit<MapImage, 'id' | 'createdAt'>) => {
    const list = read<MapImage>(K.maps);
    const item: MapImage = { ...input, id: uid(), createdAt: Date.now() };
    write(K.maps, [item, ...list]);
    return item;
  },
  remove: (id: string) => {
    write(K.maps, read<MapImage>(K.maps).filter(m => m.id !== id));
  },
};

export const zonesRepo = {
  list: () => read<ManagementZone>(K.zones),
  byField: (fieldId: string) => read<ManagementZone>(K.zones).filter(z => z.fieldId === fieldId),
  upsert: (input: Omit<ManagementZone, 'id' | 'createdAt'> & { id?: string }) => {
    const list = read<ManagementZone>(K.zones);
    if (input.id) {
      const idx = list.findIndex(z => z.id === input.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...input } as ManagementZone;
        write(K.zones, list);
        return list[idx];
      }
    }
    const item: ManagementZone = { ...input, id: uid(), createdAt: Date.now() };
    write(K.zones, [item, ...list]);
    return item;
  },
  remove: (id: string) => write(K.zones, read<ManagementZone>(K.zones).filter(z => z.id !== id)),
};

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const LAYER_LABEL: Record<MapLayerType, string> = {
  produtividade: 'Produtividade (colhedora)',
  ndvi: 'NDVI',
  ndvi_media_multianos: 'NDVI — Média multi-anos',
  evi: 'EVI',
  ctc: 'CTC',
  ctc_media_multianos: 'CTC — Média multi-anos',
  ph: 'pH',
  v_percent: 'V%',
  fertilidade: 'Fertilidade',
  textura: 'Textura do solo',
  topografia: 'Topografia / Elevação',
  condutividade: 'Condutividade elétrica',
  outro: 'Outro',
};
