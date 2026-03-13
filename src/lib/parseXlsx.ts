import * as XLSX from 'xlsx';
import { areProbablySameName, chooseBestDisplayName, normalizeName, toCanonicalName } from './normalizeName';

export interface SoilRecord {
  produtor: string;
  ano: string;
  operacao: string;
  fazenda: string;
  campo: string;
  ctc_media: number;
  ctc_min: number;
  ctc_max: number;
  ph_media: number;
  ph_min: number;
  ph_max: number;
  v_media: number;
  v_min: number;
  v_max: number;
  m_media: number;
  m_min: number;
  m_max: number;
  ca_t_media: number;
  ca_t_min: number;
  ca_t_max: number;
  mg_t_media: number;
  mg_t_min: number;
  mg_t_max: number;
  k_t_media: number;
  k_t_min: number;
  k_t_max: number;
  k_mg_media: number;
  k_mg_min: number;
  k_mg_max: number;
  p_media: number;
  p_min: number;
  p_max: number;
  ca_mg_media: number;
  ca_mg_min: number;
  ca_mg_max: number;
  calcio_media: number;
  calcio_min: number;
  calcio_max: number;
  magnesio_media: number;
  magnesio_min: number;
  magnesio_max: number;
  h_al_media: number;
  h_al_min: number;
  h_al_max: number;
  enxofre_media: number;
  enxofre_min: number;
  enxofre_max: number;
}

export const SOIL_ATTRIBUTES = [
  { key: 'ctc', label: 'CTC pH 7,0', unit: 'mmol/dm³', mediaKey: 'ctc_media', minKey: 'ctc_min', maxKey: 'ctc_max' },
  { key: 'ph', label: 'pH CaCl₂', unit: '', mediaKey: 'ph_media', minKey: 'ph_min', maxKey: 'ph_max' },
  { key: 'v', label: 'V (%)', unit: '%', mediaKey: 'v_media', minKey: 'v_min', maxKey: 'v_max' },
  { key: 'm', label: 'm (%)', unit: '%', mediaKey: 'm_media', minKey: 'm_min', maxKey: 'm_max' },
  { key: 'ca_t', label: 'Ca/T', unit: '%', mediaKey: 'ca_t_media', minKey: 'ca_t_min', maxKey: 'ca_t_max' },
  { key: 'mg_t', label: 'Mg/T', unit: '%', mediaKey: 'mg_t_media', minKey: 'mg_t_min', maxKey: 'mg_t_max' },
  { key: 'k_t', label: 'K/T', unit: '%', mediaKey: 'k_t_media', minKey: 'k_t_min', maxKey: 'k_t_max' },
  { key: 'k_mg', label: 'K', unit: 'mg/dm³', mediaKey: 'k_mg_media', minKey: 'k_mg_min', maxKey: 'k_mg_max' },
  { key: 'p', label: 'P resina', unit: 'mg/dm³', mediaKey: 'p_media', minKey: 'p_min', maxKey: 'p_max' },
  { key: 'ca_mg', label: 'Ca/Mg', unit: '', mediaKey: 'ca_mg_media', minKey: 'ca_mg_min', maxKey: 'ca_mg_max' },
  { key: 'calcio', label: 'Cálcio', unit: 'mmol/dm³', mediaKey: 'calcio_media', minKey: 'calcio_min', maxKey: 'calcio_max' },
  { key: 'magnesio', label: 'Magnésio', unit: 'mmol/dm³', mediaKey: 'magnesio_media', minKey: 'magnesio_min', maxKey: 'magnesio_max' },
  { key: 'h_al', label: 'H+Al', unit: 'mmol/dm³', mediaKey: 'h_al_media', minKey: 'h_al_min', maxKey: 'h_al_max' },
  { key: 'enxofre', label: 'Enxofre', unit: 'mg/dm³', mediaKey: 'enxofre_media', minKey: 'enxofre_min', maxKey: 'enxofre_max' },
] as const;

function parseYear(raw: string): string {
  if (!raw) return '';
  const s = raw.trim();
  // Extract year pattern like "2025/26", "Verão 2025/26", "Safrinha 2026"
  const match = s.match(/(\d{4}\/?\d{0,2})/);
  if (match) return match[1];
  return s;
}

function extractSortYear(ano: string): number {
  const match = ano.match(/(\d{4})/);
  if (!match) return 0;
  const y = parseInt(match[1]);
  // If format is like "2025/26" the first year is the start
  return y;
}

export function sortYears(years: string[]): string[] {
  return [...years].sort((a, b) => extractSortYear(a) - extractSortYear(b));
}

function numericDataScore(record: SoilRecord): number {
  const values = Object.values(record);
  let score = 0;

  values.forEach(v => {
    if (typeof v === 'number' && v > 0) score += 1;
  });

  return score;
}

function shouldMergeSimilarNames(a: string, b: string): boolean {
  if (areProbablySameName(a, b)) return true;

  const ca = toCanonicalName(a).replace(/\s+/g, '');
  const cb = toCanonicalName(b).replace(/\s+/g, '');
  if (!ca || !cb) return false;

  // Casos com perda de caracteres por codificação (ex: CORAÇÕES vs CORAES)
  if (ca.length >= 5 && cb.length >= 5) {
    const short = ca.length <= cb.length ? ca : cb;
    const long = ca.length > cb.length ? ca : cb;

    if (long.startsWith(short) || long.endsWith(short)) return true;

    const compressed = long.replace(/[AEIOU]/g, '');
    const shortCompressed = short.replace(/[AEIOU]/g, '');
    if (compressed === shortCompressed) return true;
  }

  return false;
}

function standardizeEntityNames(records: SoilRecord[], field: 'fazenda' | 'campo'): SoilRecord[] {
  const uniqueNames = [...new Set(records.map(r => r[field]).filter(Boolean))];
  const clusters: { label: string; members: string[] }[] = [];

  uniqueNames.forEach(name => {
    const existing = clusters.find(cluster => shouldMergeSimilarNames(cluster.label, name));

    if (!existing) {
      clusters.push({ label: name, members: [name] });
      return;
    }

    existing.members.push(name);
    existing.label = chooseBestDisplayName(existing.label, name);
  });

  const nameMap = new Map<string, string>();
  clusters.forEach(cluster => {
    cluster.members.forEach(member => nameMap.set(member, cluster.label));
  });

  return records.map(record => ({
    ...record,
    [field]: nameMap.get(record[field]) || record[field],
  }));
}

function deduplicateRecords(records: SoilRecord[]): SoilRecord[] {
  const map = new Map<string, SoilRecord>();

  records.forEach(record => {
    const key = [
      toCanonicalName(record.produtor),
      toCanonicalName(record.ano),
      toCanonicalName(record.operacao),
      toCanonicalName(record.fazenda),
      toCanonicalName(record.campo),
    ].join('|');

    const existing = map.get(key);
    if (!existing) {
      map.set(key, record);
      return;
    }

    // Mantém o registro mais completo
    if (numericDataScore(record) >= numericDataScore(existing)) {
      map.set(key, record);
    }
  });

  return Array.from(map.values());
}

export async function loadSoilData(): Promise<SoilRecord[]> {
  const { loadHtmData } = await import('./parseHtm');

  const [xlsxRecords, htmRecords] = await Promise.all([
    loadXlsxData(),
    loadHtmData().catch(() => [] as SoilRecord[]),
  ]);

  // Merge inicial: relatório mais recente sobrescreve quando a chave canônica bater
  const map = new Map<string, SoilRecord>();
  const key = (r: SoilRecord) => [
    toCanonicalName(r.produtor),
    toCanonicalName(r.ano),
    toCanonicalName(r.operacao),
    toCanonicalName(r.fazenda),
    toCanonicalName(r.campo),
  ].join('|');

  xlsxRecords.forEach(r => map.set(key(r), r));
  htmRecords.forEach(r => map.set(key(r), r));

  let merged = Array.from(map.values());

  // Unifica variações quebradas de nomes e remove duplicados finais
  merged = standardizeEntityNames(merged, 'fazenda');
  merged = standardizeEntityNames(merged, 'campo');

  return deduplicateRecords(merged);
}

async function loadXlsxData(): Promise<SoilRecord[]> {
  const response = await fetch('/data/relatorio_fertilidade.xlsx');
  const arrayBuffer = await response.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  const records: SoilRecord[] = [];
  let currentProdutor = '';
  let currentAno = '';
  let currentOperacao = '';
  let currentFazenda = '';
  let isDataSection = false;
  let is020 = false;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 2) continue;

    const cell0 = String(row[0] || '').trim();
    const cell1 = String(row[1] || '').trim();

    if (cell0 === 'Produtor:') {
      currentProdutor = normalizeName(cell1);
      isDataSection = false;
      continue;
    }
    if (cell0 === 'Ano:') {
      currentAno = cell1;
      isDataSection = false;
      continue;
    }
    if (cell0 === 'Operação:') {
      currentOperacao = cell1;
      is020 = currentOperacao.includes('0-20');
      isDataSection = false;
      continue;
    }
    if (cell0 === 'Fazenda' && cell1 === 'Campo') {
      isDataSection = true;
      continue;
    }
    if (cell0 === '' && (cell1 === '' || cell1.includes('mmol') || cell1.includes('7,0'))) continue;
    if (cell0.startsWith('Dados alterados')) continue;
    if (cell1 === 'Totais' || (cell0 === '' && cell1 === '')) continue;
    if (cell0 === '' && (cell1 === 'Médio' || cell1 === 'Mínimo')) continue;
    if (!isDataSection) continue;
    if (!currentProdutor || !currentAno) continue;

    if (cell0) currentFazenda = normalizeName(cell0);
    const campo = normalizeName(cell1);
    if (!campo || campo === 'TOTAIS') continue;

    const num = (idx: number): number => {
      const v = row[idx];
      if (v === undefined || v === null || v === '') return 0;
      const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
      return isNaN(n) ? 0 : n;
    };

    const record: SoilRecord = {
      produtor: currentProdutor,
      ano: currentAno,
      operacao: currentOperacao,
      fazenda: currentFazenda,
      campo,
      ctc_media: num(2), ctc_min: num(3), ctc_max: num(4),
      ph_media: num(5), ph_min: num(6), ph_max: num(7),
      v_media: num(8), v_min: num(9), v_max: num(10),
      m_media: num(11), m_min: num(12), m_max: num(13),
      ca_t_media: is020 ? num(17) : num(14),
      ca_t_min: is020 ? num(18) : num(15),
      ca_t_max: is020 ? num(19) : num(16),
      mg_t_media: is020 ? num(20) : num(17),
      mg_t_min: is020 ? num(21) : num(18),
      mg_t_max: is020 ? num(22) : num(19),
      k_t_media: is020 ? num(23) : num(20),
      k_t_min: is020 ? num(24) : num(21),
      k_t_max: is020 ? num(25) : num(22),
      k_mg_media: is020 ? num(26) : num(23),
      k_mg_min: is020 ? num(27) : num(24),
      k_mg_max: is020 ? num(28) : num(25),
      p_media: is020 ? num(29) : num(26),
      p_min: is020 ? num(30) : num(27),
      p_max: is020 ? num(31) : num(28),
      ca_mg_media: is020 ? num(32) : 0,
      ca_mg_min: is020 ? num(33) : 0,
      ca_mg_max: is020 ? num(34) : 0,
      calcio_media: is020 ? num(35) : num(32),
      calcio_min: is020 ? num(36) : num(33),
      calcio_max: is020 ? num(37) : num(34),
      magnesio_media: is020 ? num(38) : num(35),
      magnesio_min: is020 ? num(39) : num(36),
      magnesio_max: is020 ? num(40) : num(37),
      h_al_media: is020 ? num(14) : 0,
      h_al_min: is020 ? num(15) : 0,
      h_al_max: is020 ? num(16) : 0,
      enxofre_media: is020 ? 0 : num(29),
      enxofre_min: is020 ? 0 : num(30),
      enxofre_max: is020 ? 0 : num(31),
    };

    const hasData = record.ctc_media > 0 || record.ph_media > 0 || record.v_media > 0;
    if (hasData) {
      records.push(record);
    }
  }

  return records;
}

export function getUniqueValues(records: SoilRecord[], key: keyof SoilRecord): string[] {
  return [...new Set(records.map(r => String(r[key])))].filter(Boolean).sort();
}

export function getProducers(records: SoilRecord[]): string[] {
  return getUniqueValues(records, 'produtor');
}

export function getYearsForProducer(records: SoilRecord[], produtor: string): string[] {
  const filtered = records.filter(r => r.produtor === produtor);
  return sortYears(getUniqueValues(filtered, 'ano'));
}

export function getDepthLayers(records: SoilRecord[], produtor: string): string[] {
  const filtered = records.filter(r => r.produtor === produtor);
  return getUniqueValues(filtered, 'operacao');
}
