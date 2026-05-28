import * as XLSX from 'xlsx';
import { SoilRecord } from './parseXlsx';
import { normalizeName } from './normalizeName';

const STORAGE_KEY = 'tesa_imported_soil_records_v1';

const NUM_FIELDS = [
  'ctc','ph','v','m','ca_t','mg_t','k_t','k_mg','p','ca_mg','calcio','magnesio','h_al','enxofre'
] as const;

const STAT_SUFFIXES = ['media','min','max'] as const;

// Mapas para reconhecer cabeçalhos vindos do usuário
const FIELD_ALIASES: Record<string, string> = {
  // Identificação
  'cliente': 'produtor', 'produtor': 'produtor',
  'safra': 'ano', 'ano': 'ano',
  'profundidade': 'operacao', 'operacao': 'operacao', 'operação': 'operacao', 'camada': 'operacao',
  'fazenda': 'fazenda', 'propriedade': 'fazenda',
  'talhao': 'campo', 'talhão': 'campo', 'campo': 'campo',
  // Atributos (formato wide com sufixos media/min/max)
  'ctc_7_0_t_media': 'ctc_media','ctc_7_0_t_min':'ctc_min','ctc_7_0_t_max':'ctc_max',
  'ctc_media':'ctc_media','ctc_min':'ctc_min','ctc_max':'ctc_max',
  'ph_cacl_media':'ph_media','ph_cacl_min':'ph_min','ph_cacl_max':'ph_max',
  'ph_media':'ph_media','ph_min':'ph_min','ph_max':'ph_max',
  'v_pct_media':'v_media','v_pct_min':'v_min','v_pct_max':'v_max',
  'v_media':'v_media','v_min':'v_min','v_max':'v_max',
  'm_pct_media':'m_media','m_pct_min':'m_min','m_pct_max':'m_max',
  'm_media':'m_media','m_min':'m_min','m_max':'m_max',
  'h_al_media':'h_al_media','h_al_min':'h_al_min','h_al_max':'h_al_max',
  'hal_media':'h_al_media','hal_min':'h_al_min','hal_max':'h_al_max',
  'ca_t_media':'ca_t_media','ca_t_min':'ca_t_min','ca_t_max':'ca_t_max',
  'mg_t_media':'mg_t_media','mg_t_min':'mg_t_min','mg_t_max':'mg_t_max',
  'k_t_media':'k_t_media','k_t_min':'k_t_min','k_t_max':'k_t_max',
  'k_mg_dm3_media':'k_mg_media','k_mg_dm3_min':'k_mg_min','k_mg_dm3_max':'k_mg_max',
  'k_mg_media':'k_mg_media','k_mg_min':'k_mg_min','k_mg_max':'k_mg_max',
  'p_res_media':'p_media','p_res_min':'p_min','p_res_max':'p_max',
  'p_media':'p_media','p_min':'p_min','p_max':'p_max',
  'p_resina_media':'p_media','p_resina_min':'p_min','p_resina_max':'p_max',
  'ca_mg_rel_media':'ca_mg_media','ca_mg_rel_min':'ca_mg_min','ca_mg_rel_max':'ca_mg_max',
  'ca_mg_media':'ca_mg_media','ca_mg_min':'ca_mg_min','ca_mg_max':'ca_mg_max',
  'enxofre_media':'enxofre_media','enxofre_min':'enxofre_min','enxofre_max':'enxofre_max',
  'calcio_media':'calcio_media','calcio_min':'calcio_min','calcio_max':'calcio_max',
  'magnesio_media':'magnesio_media','magnesio_min':'magnesio_min','magnesio_max':'magnesio_max',
};

function canonHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[^\w]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseNum(v: any): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = parseFloat(String(v).replace(/[^\d,.\-]/g, '').replace(',', '.'));
  return isFinite(n) ? n : 0;
}

function emptyRecord(): SoilRecord {
  const r: any = { produtor:'', regiao:'Triângulo Mineiro', ano:'', operacao:'', fazenda:'', campo:'' };
  for (const f of NUM_FIELDS) for (const s of STAT_SUFFIXES) r[`${f}_${s}`] = 0;
  return r;
}

const SUMMARY_TOKENS = ['total','totais','medio','média','media','minimo','mínimo','maximo','máximo','geral'];
function isSummaryRow(values: string[]): boolean {
  const joined = values.join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return SUMMARY_TOKENS.some(t => joined.includes(t)) && !joined.match(/\d{4}/);
}

export interface ValidationIssue {
  row: number;
  field?: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ImportResult {
  records: SoilRecord[];
  issues: ValidationIssue[];
  rawCount: number;
}

function validateRecord(r: SoilRecord, rowIdx: number): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!r.produtor) issues.push({ row: rowIdx, field: 'produtor', message: 'Cliente/Produtor ausente', severity: 'error' });
  if (!r.ano) issues.push({ row: rowIdx, field: 'ano', message: 'Safra/Ano ausente', severity: 'error' });
  if (!r.operacao) issues.push({ row: rowIdx, field: 'operacao', message: 'Profundidade ausente', severity: 'error' });
  else if (!/0-20|20-40/.test(r.operacao)) issues.push({ row: rowIdx, field: 'operacao', message: `Profundidade "${r.operacao}" não reconhecida (esperado 0-20cm ou 20-40cm)`, severity: 'warning' });
  if (!r.fazenda) issues.push({ row: rowIdx, field: 'fazenda', message: 'Fazenda ausente', severity: 'error' });
  if (!r.campo) issues.push({ row: rowIdx, field: 'campo', message: 'Talhão ausente', severity: 'error' });
  if (r.ph_media && (r.ph_media < 3 || r.ph_media > 9)) issues.push({ row: rowIdx, field: 'ph_media', message: `pH ${r.ph_media} fora do intervalo 3-9`, severity: 'error' });
  if (r.v_media && (r.v_media < 0 || r.v_media > 100)) issues.push({ row: rowIdx, field: 'v_media', message: `V% ${r.v_media} fora do intervalo 0-100`, severity: 'error' });
  if (r.m_media && (r.m_media < 0 || r.m_media > 100)) issues.push({ row: rowIdx, field: 'm_media', message: `m% ${r.m_media} fora de 0-100`, severity: 'warning' });
  const hasData = NUM_FIELDS.some(f => (r as any)[`${f}_media`] > 0);
  if (!hasData) issues.push({ row: rowIdx, message: 'Linha sem nenhum atributo numérico válido', severity: 'error' });
  // Regra de profundidade x atributo
  if (/0-20/.test(r.operacao) && r.enxofre_media > 0) issues.push({ row: rowIdx, field: 'enxofre_media', message: 'Enxofre é esperado apenas em 20-40cm', severity: 'warning' });
  if (/20-40/.test(r.operacao) && r.h_al_media > 0) issues.push({ row: rowIdx, field: 'h_al_media', message: 'H+Al é esperado apenas em 0-20cm', severity: 'warning' });
  return issues;
}

function rowsToRecords(rows: any[][]): ImportResult {
  const issues: ValidationIssue[] = [];
  const records: SoilRecord[] = [];
  if (!rows.length) return { records, issues, rawCount: 0 };

  // localiza header
  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const cells = (rows[i] || []).map(c => canonHeader(String(c)));
    if (cells.some(c => c === 'cliente' || c === 'produtor') && cells.some(c => c === 'safra' || c === 'ano')) {
      headerIdx = i; break;
    }
  }
  if (headerIdx < 0) {
    issues.push({ row: 0, message: 'Cabeçalho não encontrado. Esperado colunas Cliente, Safra, Profundidade, Fazenda, Talhão e atributos.', severity: 'error' });
    return { records, issues, rawCount: 0 };
  }

  const headers = rows[headerIdx].map((h: any) => canonHeader(String(h)));
  const colMap: { idx: number; field: string }[] = [];
  headers.forEach((h, i) => {
    const f = FIELD_ALIASES[h];
    if (f) colMap.push({ idx: i, field: f });
  });

  if (!colMap.some(c => c.field === 'produtor')) {
    issues.push({ row: headerIdx, message: 'Coluna Cliente/Produtor ausente', severity: 'error' });
    return { records, issues, rawCount: 0 };
  }

  let rawCount = 0;
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every(c => c === '' || c === null || c === undefined)) continue;
    const strs = row.map(c => String(c ?? ''));
    if (isSummaryRow(strs)) continue;
    rawCount++;
    const rec = emptyRecord();
    for (const { idx, field } of colMap) {
      const val = row[idx];
      if (field === 'produtor' || field === 'fazenda' || field === 'campo') {
        (rec as any)[field] = normalizeName(String(val ?? '').trim());
      } else if (field === 'ano' || field === 'operacao') {
        (rec as any)[field] = String(val ?? '').trim();
      } else {
        (rec as any)[field] = parseNum(val);
      }
    }
    // Região
    const up = rec.produtor.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    rec.regiao = up.includes('HARALD') ? 'Paracatu' : 'Triângulo Mineiro';

    const recIssues = validateRecord(rec, i + 1);
    issues.push(...recIssues);
    const hasError = recIssues.some(x => x.severity === 'error');
    if (!hasError) records.push(rec);
  }
  return { records, issues, rawCount };
}

export async function parseImportFile(file: File): Promise<ImportResult> {
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();

  if (name.endsWith('.csv')) {
    const text = new TextDecoder('utf-8').decode(buf);
    const wb = XLSX.read(text, { type: 'string' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
    return rowsToRecords(rows);
  }

  if (name.endsWith('.html') || name.endsWith('.htm')) {
    const text = new TextDecoder('utf-8').decode(buf);
    const wb = XLSX.read(text, { type: 'string' });
    // Tenta cada aba até encontrar dados válidos
    let best: ImportResult | null = null;
    for (const sn of wb.SheetNames) {
      const sheet = wb.Sheets[sn];
      const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
      const r = rowsToRecords(rows);
      if (!best || r.records.length > best.records.length) best = r;
    }
    return best ?? { records: [], issues: [{ row: 0, message: 'Nenhuma tabela encontrada no HTML', severity: 'error' }], rawCount: 0 };
  }

  // xlsx / xls
  const wb = XLSX.read(buf, { type: 'array' });
  let best: ImportResult | null = null;
  for (const sn of wb.SheetNames) {
    const sheet = wb.Sheets[sn];
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
    const r = rowsToRecords(rows);
    if (!best || r.records.length > best.records.length) best = r;
  }
  return best ?? { records: [], issues: [{ row: 0, message: 'Nenhuma planilha válida encontrada', severity: 'error' }], rawCount: 0 };
}

export function loadImportedRecords(): SoilRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SoilRecord[];
  } catch { return []; }
}

export function saveImportedRecords(records: SoilRecord[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export function appendImportedRecords(newRecords: SoilRecord[]): SoilRecord[] {
  const existing = loadImportedRecords();
  const merged = [...existing, ...newRecords];
  saveImportedRecords(merged);
  return merged;
}

export function clearImportedRecords(): void {
  localStorage.removeItem(STORAGE_KEY);
}
