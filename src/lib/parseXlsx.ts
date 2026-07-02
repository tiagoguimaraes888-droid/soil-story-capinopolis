import * as XLSX from 'xlsx';
import { areProbablySameName, chooseBestDisplayName, normalizeName, toCanonicalName } from './normalizeName';
import { parseBlockFormat } from './importSoilData';

export type Regiao = 'Triângulo Mineiro' | 'Paracatu' | 'Noroeste de Minas';

export interface SoilRecord {
  produtor: string;
  regiao: Regiao;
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

/**
 * Mapeia produtor (nome canônico em caixa alta, sem acentos) -> região.
 * Default (não listado) = Triângulo Mineiro.
 */
const CLIENT_REGIAO: Record<string, Regiao> = {
  'HARALD GERMENDORFF': 'Paracatu',
  'TARCISIO BARINI JUNIOR': 'Noroeste de Minas',
};

function regiaoForProdutor(produtor: string): Regiao {
  const key = (produtor || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return CLIENT_REGIAO[key] ?? 'Triângulo Mineiro';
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

function standardizeEntityNames(records: SoilRecord[], field: 'produtor' | 'fazenda' | 'campo'): SoilRecord[] {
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
  const merged = await loadXlsxData();
  let imported: SoilRecord[] = [];
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('tesa_imported_soil_records_v1') : null;
    if (raw) imported = JSON.parse(raw) as SoilRecord[];
  } catch { /* ignore */ }
  return deduplicateRecords([...merged, ...imported]);
}

/**
 * Mapeia o nome do indicador da planilha consolidada para o campo do SoilRecord.
 * Formato do indicador: "NomeIndicador - Média/Mínimo/Máximo"
 */
function mapIndicatorToField(indicator: string): { field: keyof SoilRecord; } | null {
  const lower = indicator.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Detecta sufixo: media, min, max
  let suffix: '_media' | '_min' | '_max';
  if (lower.includes('media')) suffix = '_media';
  else if (lower.includes('minimo') || lower.includes('min')) suffix = '_min';
  else if (lower.includes('maximo') || lower.includes('max')) suffix = '_max';
  else return null;

  // Mapeia indicador para prefixo
  let prefix: string | null = null;
  if (lower.includes('ctc')) prefix = 'ctc';
  else if (lower.includes('ph cac') || lower.includes('ph(cac')) prefix = 'ph';
  else if (lower.match(/\bv\s*\(%?\)/)) prefix = 'v';
  else if (lower.match(/\bm\s*\(%?\)/) && !lower.includes('mg') && !lower.includes('magn') && !lower.includes('ca+mg') && !lower.includes('ca/mg')) prefix = 'm';
  else if (lower.includes('h + al') || lower.includes('h+al')) prefix = 'h_al';
  else if (lower.includes('ca/t')) prefix = 'ca_t';
  else if (lower.includes('mg/t')) prefix = 'mg_t';
  else if (lower.includes('k/t')) prefix = 'k_t';
  else if (lower.includes('k mg') || lower.includes('k(mg') || lower.match(/\bk\b.*mg\/dm/)) prefix = 'k_mg';
  else if (lower.includes('p res') || lower.includes('p(res') || lower.includes('presina')) prefix = 'p';
  else if (lower.includes('ca/mg')) prefix = 'ca_mg';
  else if (lower.includes('ca+mg')) return null; // não temos campo ca+mg
  else if (lower.includes('calcio') || lower.includes('calcium')) prefix = 'calcio';
  else if (lower.includes('magnesio') || lower.includes('magn')) prefix = 'magnesio';
  else if (lower.includes('enxofre') || lower.includes('s-so4') || lower.includes('sulfur')) prefix = 'enxofre';
  else return null;

  return { field: `${prefix}${suffix}` as keyof SoilRecord };
}

function emptySoilRecord(produtor: string, ano: string, operacao: string, fazenda: string, campo: string): SoilRecord {
  return {
    produtor, regiao: regiaoForProdutor(produtor), ano, operacao, fazenda, campo,
    ctc_media: 0, ctc_min: 0, ctc_max: 0,
    ph_media: 0, ph_min: 0, ph_max: 0,
    v_media: 0, v_min: 0, v_max: 0,
    m_media: 0, m_min: 0, m_max: 0,
    ca_t_media: 0, ca_t_min: 0, ca_t_max: 0,
    mg_t_media: 0, mg_t_min: 0, mg_t_max: 0,
    k_t_media: 0, k_t_min: 0, k_t_max: 0,
    k_mg_media: 0, k_mg_min: 0, k_mg_max: 0,
    p_media: 0, p_min: 0, p_max: 0,
    ca_mg_media: 0, ca_mg_min: 0, ca_mg_max: 0,
    calcio_media: 0, calcio_min: 0, calcio_max: 0,
    magnesio_media: 0, magnesio_min: 0, magnesio_max: 0,
    h_al_media: 0, h_al_min: 0, h_al_max: 0,
    enxofre_media: 0, enxofre_min: 0, enxofre_max: 0,
  };
}

/** Mapeamento de colunas do formato wide para campos do SoilRecord */
const WIDE_COLUMN_MAP: Record<string, keyof SoilRecord> = {
  'CTC_7_0_T_media': 'ctc_media', 'CTC_7_0_T_min': 'ctc_min', 'CTC_7_0_T_max': 'ctc_max',
  'pH_CaCl_media': 'ph_media', 'pH_CaCl_min': 'ph_min', 'pH_CaCl_max': 'ph_max',
  'V_pct_media': 'v_media', 'V_pct_min': 'v_min', 'V_pct_max': 'v_max',
  'm_pct_media': 'm_media', 'm_pct_min': 'm_min', 'm_pct_max': 'm_max',
  'H_Al_media': 'h_al_media', 'H_Al_min': 'h_al_min', 'H_Al_max': 'h_al_max',
  'Ca_T_media': 'ca_t_media', 'Ca_T_min': 'ca_t_min', 'Ca_T_max': 'ca_t_max',
  'Mg_T_media': 'mg_t_media', 'Mg_T_min': 'mg_t_min', 'Mg_T_max': 'mg_t_max',
  'K_T_media': 'k_t_media', 'K_T_min': 'k_t_min', 'K_T_max': 'k_t_max',
  'K_mg_dm3_media': 'k_mg_media', 'K_mg_dm3_min': 'k_mg_min', 'K_mg_dm3_max': 'k_mg_max',
  'P_res_media': 'p_media', 'P_res_min': 'p_min', 'P_res_max': 'p_max',
  'Ca_Mg_rel_media': 'ca_mg_media', 'Ca_Mg_rel_min': 'ca_mg_min', 'Ca_Mg_rel_max': 'ca_mg_max',
  'Enxofre_media': 'enxofre_media', 'Enxofre_min': 'enxofre_min', 'Enxofre_max': 'enxofre_max',
  'Calcio_media': 'calcio_media', 'Calcio_min': 'calcio_min', 'Calcio_max': 'calcio_max',
  'Magnesio_media': 'magnesio_media', 'Magnesio_min': 'magnesio_min', 'Magnesio_max': 'magnesio_max',
};

async function loadXlsxData(): Promise<SoilRecord[]> {
  const response = await fetch(`/data/relatorio_fertilidade.xlsx?v=${Date.now()}`);
  const arrayBuffer = await response.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });

  // Tenta primeiro o formato "Base consolidada" (com header "Cliente")
  let rows: any[][] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const sheetRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const headerRow = sheetRows.find(r => String(r[0] || '').trim().toLowerCase() === 'cliente');
    if (headerRow) {
      rows = sheetRows;
      if (sheetName.toLowerCase().includes('consolidad')) break;
    }
  }

  if (rows.length > 0) {
    const headerIdx = rows.findIndex(r => String(r[0] || '').trim().toLowerCase() === 'cliente');
    if (headerIdx >= 0) {
      const headers = rows[headerIdx].map((h: any) => String(h || '').trim());
      const isWide = headers.some(h => WIDE_COLUMN_MAP[h] !== undefined);
      if (isWide) return loadWideFormat(rows, headerIdx, headers);
      return loadLongFormat(rows, headerIdx);
    }
  }

  // Fallback: formato BLOCO (Relatório de Fertilidade TESA)
  // Estrutura com cabeçalhos "Produtor:", "Ano:", "Operação:" e tabela
  // Fazenda | Campo | atributos... — uma seção por (produtor, ano, operação).
  const blockRecords: SoilRecord[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const sheetRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
    const isBlock = sheetRows.slice(0, 500).some(r => {
      if (!r) return false;
      const c0 = String(r[0] ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const c1 = String(r[1] ?? '').toLowerCase();
      return c0.startsWith('produtor') || (c0 === 'fazenda' && c1 === 'campo');
    });
    if (!isBlock) continue;
    const { records } = parseBlockFormat(sheetRows);
    blockRecords.push(...records);
  }
  return blockRecords;
}


function loadWideFormat(rows: any[][], headerIdx: number, headers: string[]): SoilRecord[] {
  // Mapeia índice da coluna -> campo do SoilRecord
  const colMap: { idx: number; field: keyof SoilRecord }[] = [];
  headers.forEach((h, i) => {
    const field = WIDE_COLUMN_MAP[h];
    if (field) colMap.push({ idx: i, field });
  });

  const records: SoilRecord[] = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || !row[0]) continue;

    const cliente = normalizeName(String(row[0] || '').trim());
    const ano = String(row[1] || '').trim();
    const profundidade = String(row[2] || '').trim();
    const fazenda = normalizeName(String(row[3] || '').trim());
    const campo = normalizeName(String(row[4] || '').trim());

    if (!cliente || !ano) continue;

    const record = emptySoilRecord(cliente, ano, profundidade, fazenda, campo);

    for (const { idx, field } of colMap) {
      const val = parseFloat(String(row[idx] || '0').replace(',', '.')) || 0;
      (record as any)[field] = val;
    }

    if (record.ctc_media > 0 || record.ph_media > 0 || record.v_media > 0) {
      records.push(record);
    }
  }

  return records;
}

function loadLongFormat(rows: any[][], headerIdx: number): SoilRecord[] {
  const recordMap = new Map<string, SoilRecord>();

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 8) continue;

    const cliente = normalizeName(String(row[0] || '').trim());
    const ano = String(row[1] || '').trim();
    const operacao = String(row[2] || '').trim();
    const fazenda = normalizeName(String(row[3] || '').trim());
    const talhao = normalizeName(String(row[4] || '').trim());
    const indicador = String(row[5] || '').trim();
    const valor = parseFloat(String(row[7] || '0').replace(',', '.')) || 0;

    if (!cliente || !ano || !talhao || !indicador) continue;

    const key = `${cliente}|${ano}|${operacao}|${fazenda}|${talhao}`;
    if (!recordMap.has(key)) {
      recordMap.set(key, emptySoilRecord(cliente, ano, operacao, fazenda, talhao));
    }

    const mapping = mapIndicatorToField(indicador);
    if (mapping) {
      (recordMap.get(key)! as any)[mapping.field] = valor;
    }
  }

  return Array.from(recordMap.values()).filter(r =>
    r.ctc_media > 0 || r.ph_media > 0 || r.v_media > 0
  );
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
