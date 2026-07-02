import * as XLSX from 'xlsx';
import { SoilRecord, Regiao } from './parseXlsx';
import { normalizeName } from './normalizeName';

const STORAGE_KEY = 'tesa_imported_soil_records_v1';

const NUM_FIELDS = [
  'ctc','ph','v','m','ca_t','mg_t','k_t','k_mg','p','ca_mg','calcio','magnesio','h_al','enxofre'
] as const;

const STAT_SUFFIXES = ['media','min','max'] as const;

// ============================================================
// Helpers
// ============================================================

function canonHeader(h: string): string {
  return String(h ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[^\w]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseNum(v: any): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v).replace(/\s/g, '').replace(/[^\d,.\-]/g, '');
  if (!s) return 0;
  // pt-BR: vírgula decimal
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = parseFloat(normalized);
  return isFinite(n) ? n : 0;
}

function regiaoFor(produtor: string): Regiao {
  const up = produtor.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (up.includes('HARALD')) return 'Paracatu';
  if (up.includes('TARCISIO') && up.includes('BARINI')) return 'Noroeste de Minas';
  return 'Triângulo Mineiro';
}

function emptyRecord(produtor='', ano='', operacao='', fazenda='', campo=''): SoilRecord {
  const r: any = { produtor, regiao: regiaoFor(produtor), ano, operacao, fazenda, campo };
  for (const f of NUM_FIELDS) for (const s of STAT_SUFFIXES) r[`${f}_${s}`] = 0;
  return r;
}

const SUMMARY_TOKENS = ['total','totais','medio','media','minimo','maximo','geral'];
function isSummaryToken(s: string): boolean {
  const t = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return SUMMARY_TOKENS.includes(t);
}

function yieldToBrowser(): Promise<void> {
  return new Promise(res => setTimeout(res, 0));
}

// ============================================================
// Aliases (formato wide com uma linha de cabeçalho)
// ============================================================

const FIELD_ALIASES: Record<string, string> = {
  'cliente': 'produtor', 'produtor': 'produtor',
  'safra': 'ano', 'ano': 'ano',
  'profundidade': 'operacao', 'operacao': 'operacao', 'camada': 'operacao',
  'fazenda': 'fazenda', 'propriedade': 'fazenda',
  'talhao': 'campo', 'campo': 'campo',
  'ctc_7_0_t_media':'ctc_media','ctc_7_0_t_min':'ctc_min','ctc_7_0_t_max':'ctc_max',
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
  'p_resina_media':'p_media','p_resina_min':'p_min','p_resina_max':'p_max',
  'p_media':'p_media','p_min':'p_min','p_max':'p_max',
  'ca_mg_rel_media':'ca_mg_media','ca_mg_rel_min':'ca_mg_min','ca_mg_rel_max':'ca_mg_max',
  'ca_mg_media':'ca_mg_media','ca_mg_min':'ca_mg_min','ca_mg_max':'ca_mg_max',
  'enxofre_media':'enxofre_media','enxofre_min':'enxofre_min','enxofre_max':'enxofre_max',
  'calcio_media':'calcio_media','calcio_min':'calcio_min','calcio_max':'calcio_max',
  'magnesio_media':'magnesio_media','magnesio_min':'magnesio_min','magnesio_max':'magnesio_max',
};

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

function validateRecord(r: SoilRecord, rowIdx: number, issues: ValidationIssue[]): boolean {
  let hasError = false;
  if (!r.produtor) { issues.push({ row: rowIdx, field: 'produtor', message: 'Cliente/Produtor ausente', severity: 'error' }); hasError = true; }
  if (!r.ano) { issues.push({ row: rowIdx, field: 'ano', message: 'Safra/Ano ausente', severity: 'error' }); hasError = true; }
  if (!r.operacao) { issues.push({ row: rowIdx, field: 'operacao', message: 'Profundidade ausente', severity: 'error' }); hasError = true; }
  else if (!/0-?20|20-?40/.test(r.operacao)) issues.push({ row: rowIdx, field: 'operacao', message: `Profundidade "${r.operacao}" não reconhecida`, severity: 'warning' });
  if (!r.fazenda) { issues.push({ row: rowIdx, field: 'fazenda', message: 'Fazenda ausente', severity: 'error' }); hasError = true; }
  if (!r.campo) { issues.push({ row: rowIdx, field: 'campo', message: 'Talhão ausente', severity: 'error' }); hasError = true; }
  if (r.ph_media && (r.ph_media < 3 || r.ph_media > 9)) { issues.push({ row: rowIdx, field: 'ph_media', message: `pH ${r.ph_media} fora de 3-9`, severity: 'error' }); hasError = true; }
  if (r.v_media && (r.v_media < 0 || r.v_media > 100)) { issues.push({ row: rowIdx, field: 'v_media', message: `V% ${r.v_media} fora de 0-100`, severity: 'error' }); hasError = true; }
  if (r.m_media && (r.m_media < 0 || r.m_media > 100)) issues.push({ row: rowIdx, field: 'm_media', message: `m% ${r.m_media} fora de 0-100`, severity: 'warning' });
  const hasData = NUM_FIELDS.some(f => (r as any)[`${f}_media`] > 0);
  if (!hasData) { issues.push({ row: rowIdx, message: 'Linha sem nenhum atributo numérico', severity: 'error' }); hasError = true; }
  return !hasError;
}

// ============================================================
// Parser do formato BLOCO (Relatório de Fertilidade TESA)
// Estrutura: linhas "Produtor:", "Ano:", "Operação:" + tabela
// Fazenda | Campo | Média CTC pH | Min | Max | Média pH CaCl | ...
// ============================================================

export function parseBlockFormat(rows: any[][]): ImportResult {
  const issues: ValidationIssue[] = [];
  const records: SoilRecord[] = [];
  let rawCount = 0;

  let produtor = '', ano = '', operacao = '', fazenda = '';
  let inData = false;
  let is020 = false;

  const txt = (v: any) => String(v ?? '').replace(/\u00a0/g, '').trim();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    const cells = row.map(txt);
    if (cells.every(c => c === '')) continue;

    const c0 = cells[0] || '';
    const c1 = cells[1] || '';
    const c0l = c0.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    // Marcadores de contexto
    if (c0l.startsWith('produtor')) { produtor = normalizeName(c1 || cells[2] || ''); inData = false; continue; }
    if (c0l.startsWith('ano')) { ano = c1 || cells[2] || ''; inData = false; continue; }
    if (c0l.startsWith('opera')) { operacao = c1 || cells[2] || ''; is020 = /0-?20/.test(operacao); inData = false; continue; }

    // Cabeçalho da tabela: "Fazenda" + "Campo"
    if (c0l === 'fazenda' && c1.toLowerCase() === 'campo') { inData = true; continue; }

    if (!inData || !produtor || !ano) continue;

    // Linha de unidades / sub-cabeçalho (mmol/dm³, %, 7,0 (T))
    const joined = cells.slice(0, 6).join(' ').toLowerCase();
    if (joined.includes('mmol') || joined.includes('7,0') || joined.match(/\(\s*%?\s*\)/)) continue;
    // Linha "Média/Mínimo/Máximo" embaixo dos números (totais)
    if (isSummaryToken(c1) || isSummaryToken(c0)) continue;

    // Linha "Totais"
    if (c1.toLowerCase() === 'totais' || c0.toLowerCase() === 'totais') continue;

    const fazendaCell = cells[0];
    const campoCell = cells[1];
    if (!campoCell) continue;
    if (isSummaryToken(campoCell)) continue;

    const campo = normalizeName(campoCell);
    if (!campo || campo.toUpperCase() === 'TOTAIS') continue;

    if (fazendaCell) fazenda = normalizeName(fazendaCell);
    if (!fazenda) continue;

    // Verifica se há números reais
    const nums = cells.slice(2).map(parseNum);
    if (!nums.some(n => n > 0)) continue;

    rawCount++;
    const rec = emptyRecord(produtor, ano, operacao, fazenda, campo);
    const n = (idx: number) => parseNum(cells[idx]);

    rec.ctc_media = n(2); rec.ctc_min = n(3); rec.ctc_max = n(4);
    rec.ph_media = n(5); rec.ph_min = n(6); rec.ph_max = n(7);
    rec.v_media = n(8); rec.v_min = n(9); rec.v_max = n(10);
    rec.m_media = n(11); rec.m_min = n(12); rec.m_max = n(13);

    if (is020) {
      rec.h_al_media = n(14); rec.h_al_min = n(15); rec.h_al_max = n(16);
      rec.ca_t_media = n(17); rec.ca_t_min = n(18); rec.ca_t_max = n(19);
      rec.mg_t_media = n(20); rec.mg_t_min = n(21); rec.mg_t_max = n(22);
      rec.k_t_media = n(23); rec.k_t_min = n(24); rec.k_t_max = n(25);
      rec.k_mg_media = n(26); rec.k_mg_min = n(27); rec.k_mg_max = n(28);
      rec.p_media = n(29); rec.p_min = n(30); rec.p_max = n(31);
      rec.ca_mg_media = n(32); rec.ca_mg_min = n(33); rec.ca_mg_max = n(34);
      rec.calcio_media = n(35); rec.calcio_min = n(36); rec.calcio_max = n(37);
      rec.magnesio_media = n(38); rec.magnesio_min = n(39); rec.magnesio_max = n(40);
    } else {
      rec.ca_t_media = n(14); rec.ca_t_min = n(15); rec.ca_t_max = n(16);
      rec.mg_t_media = n(17); rec.mg_t_min = n(18); rec.mg_t_max = n(19);
      rec.k_t_media = n(20); rec.k_t_min = n(21); rec.k_t_max = n(22);
      rec.k_mg_media = n(23); rec.k_mg_min = n(24); rec.k_mg_max = n(25);
      rec.p_media = n(26); rec.p_min = n(27); rec.p_max = n(28);
      rec.enxofre_media = n(29); rec.enxofre_min = n(30); rec.enxofre_max = n(31);
      rec.calcio_media = n(32); rec.calcio_min = n(33); rec.calcio_max = n(34);
      rec.magnesio_media = n(35); rec.magnesio_min = n(36); rec.magnesio_max = n(37);
    }

    if (validateRecord(rec, i + 1, issues)) records.push(rec);
  }

  return { records, issues, rawCount };
}

// ============================================================
// Parser do formato WIDE (uma linha de cabeçalho com Cliente, Safra, ...)
// ============================================================

function parseWideFormat(rows: any[][]): ImportResult {
  const issues: ValidationIssue[] = [];
  const records: SoilRecord[] = [];

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const cells = (rows[i] || []).map((c: any) => canonHeader(String(c)));
    if (cells.some(c => c === 'cliente' || c === 'produtor') && cells.some(c => c === 'safra' || c === 'ano')) {
      headerIdx = i; break;
    }
  }
  if (headerIdx < 0) return { records: [], issues: [{ row: 0, message: 'Cabeçalho wide não encontrado', severity: 'error' }], rawCount: 0 };

  const headers = (rows[headerIdx] as any[]).map((h: any) => canonHeader(String(h)));
  const colMap: { idx: number; field: string }[] = [];
  headers.forEach((h, i) => { const f = FIELD_ALIASES[h]; if (f) colMap.push({ idx: i, field: f }); });

  let rawCount = 0;
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c: any) => c === '' || c === null || c === undefined)) continue;
    const strs = row.map((c: any) => String(c ?? ''));
    if (strs.slice(0, 5).some((s: string) => isSummaryToken(s))) continue;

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
    rec.regiao = regiaoFor(rec.produtor);
    if (validateRecord(rec, i + 1, issues)) records.push(rec);
  }
  return { records, issues, rawCount };
}

// ============================================================
// Orquestração: tenta os dois formatos em cada aba
// ============================================================

function parseRows(rows: any[][]): ImportResult {
  if (!rows.length) return { records: [], issues: [{ row: 0, message: 'Planilha vazia', severity: 'error' }], rawCount: 0 };

  // Detecta formato bloco se existir linha "Produtor:" ou "Fazenda" + "Campo"
  const isBlock = rows.slice(0, 200).some(r => {
    if (!r) return false;
    const c0 = String(r[0] ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const c1 = String(r[1] ?? '').toLowerCase();
    return c0.startsWith('produtor') || (c0 === 'fazenda' && c1 === 'campo');
  });

  if (isBlock) {
    const r = parseBlockFormat(rows);
    if (r.records.length > 0) return r;
  }
  return parseWideFormat(rows);
}

// ============================================================
// Leitura do arquivo (HTML, CSV, XLSX) com suporte a grandes
// ============================================================

const HTML_THRESHOLD_MB = 50; // limites mais permissivos

async function readHtmlSheets(file: File): Promise<any[][][]> {
  // Para HTML grande, usamos DOMParser direto que é mais rápido que XLSX.read em HTML longo
  const text = await file.text();
  const sizeMB = text.length / 1024 / 1024;
  if (sizeMB > HTML_THRESHOLD_MB) {
    console.warn(`Arquivo HTML grande (${sizeMB.toFixed(1)}MB) — processando com DOMParser`);
  }
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  if (tables.length === 0) {
    // fallback para XLSX.read (tenta sniff)
    const wb = XLSX.read(text, { type: 'string' });
    return wb.SheetNames.map(n => XLSX.utils.sheet_to_json<any[]>(wb.Sheets[n], { header: 1, defval: '', raw: false }));
  }
  return tables.map(table => {
    const trs = Array.from(table.querySelectorAll('tr'));
    return trs.map(tr => Array.from(tr.querySelectorAll('th,td')).map(td => (td.textContent || '').replace(/\u00a0/g, '').trim()));
  });
}

export async function parseImportFile(file: File): Promise<ImportResult> {
  const name = file.name.toLowerCase();

  // Leitura tolerante a tamanho
  let sheets: any[][][] = [];

  if (name.endsWith('.csv')) {
    const text = await file.text();
    const wb = XLSX.read(text, { type: 'string', raw: false });
    sheets = wb.SheetNames.map(n => XLSX.utils.sheet_to_json<any[]>(wb.Sheets[n], { header: 1, defval: '', raw: false }));
  } else if (name.endsWith('.html') || name.endsWith('.htm')) {
    sheets = await readHtmlSheets(file);
  } else {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', dense: true, cellDates: false, cellNF: false, cellStyles: false });
    sheets = wb.SheetNames.map(n => XLSX.utils.sheet_to_json<any[]>(wb.Sheets[n], { header: 1, defval: '', raw: false }));
  }

  // Processa cada sheet em chunks para não travar a UI
  let best: ImportResult | null = null;
  for (const rows of sheets) {
    await yieldToBrowser();
    const res = parseRows(rows);
    if (!best || res.records.length > best.records.length) best = res;
  }

  return best ?? { records: [], issues: [{ row: 0, message: 'Nenhuma tabela válida encontrada', severity: 'error' }], rawCount: 0 };
}

// ============================================================
// Persistência local
// ============================================================

export function loadImportedRecords(): SoilRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SoilRecord[];
  } catch { return []; }
}

export function saveImportedRecords(records: SoilRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (e) {
    console.error('Falha ao salvar importação (storage cheio?):', e);
    throw new Error('Armazenamento local cheio. Limpe importações anteriores.');
  }
}

export function appendImportedRecords(newRecords: SoilRecord[]): SoilRecord[] {
  const existing = loadImportedRecords();
  // Deduplica por chave produtor|ano|operacao|fazenda|campo
  const map = new Map<string, SoilRecord>();
  for (const r of [...existing, ...newRecords]) {
    const k = `${r.produtor}|${r.ano}|${r.operacao}|${r.fazenda}|${r.campo}`;
    map.set(k, r); // novo sobrescreve antigo
  }
  const merged = Array.from(map.values());
  saveImportedRecords(merged);
  return merged;
}

export function clearImportedRecords(): void {
  localStorage.removeItem(STORAGE_KEY);
}
