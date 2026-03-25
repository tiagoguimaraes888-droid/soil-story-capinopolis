import * as XLSX from 'xlsx';
import { normalizeName } from './normalizeName';

export interface SamplingRecord {
  pedido: string;
  projeto: string;
  regiao: string;
  cliente: string;
  fazenda: string;
  talhao: string;
  safra: string;
  tipoAnalise: string;
  servico: string;
  semAmostragem: boolean;
  areaProjeto: number;
  pontos020: number;
  pontos2040: number;
  totalPontos: number;
  dataLiberacao: string | null;
  dataColeta: string | null;
  amostrador: string;
  pontosArtur: number;
  pontosBruno: number;
  pontosCarlos: number;
  pontosWillian: number;
  totalColetado: number;
  status: 'Concluído' | 'Pendente' | 'Parcial';
  areaOficial: number;
  dataEnvioLab: string | null;
  dataEntregaLab: string | null;
  // Geoprocessamento
  dataRecebimentoLaudos: string | null;
  dataLancamentoResultados: string | null;
  dataGeracaoEquacoes: string | null;
  dataRecomendacoes: string | null;
  observacoes: string;
}

function excelDateToStr(val: any): string | null {
  if (!val || val === '' || val === 'S/ COLETA' || val === 'CANCELADA') return null;
  if (typeof val === 'number') {
    const d = new Date((val - 25569) * 86400000);
    if (isNaN(d.getTime())) return null;
    return d.toISOString().split('T')[0];
  }
  const s = String(val).trim();
  if (!s || s === '0') return null;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    let y = parseInt(m[3]);
    if (y < 100) y += 2000;
    return `${y}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`;
  }
  return s;
}

function getRegiao(projeto: string): string {
  const p = projeto.toUpperCase().trim();
  if (p === 'CAP') return 'CAPINÓPOLIS';
  if (p.startsWith('P') && /^P\d/.test(p)) return 'PARACATU';
  if (p === '-' || !p) return 'OUTROS';
  return p;
}

export async function loadSamplingData(): Promise<SamplingRecord[]> {
  const response = await fetch('/data/controle_amostragem.xlsx');
  const buf = await response.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });

  const sheet = wb.Sheets['Controle 2026'];
  if (!sheet) return [];

  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const records: SamplingRecord[] = [];

  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    if (!r || (!r[0] && !r[2])) break;

    const cliente = normalizeName(String(r[2] || '').trim());
    if (!cliente) continue;

    const status = String(r[21] || '').trim();
    if (!['Concluído', 'Pendente', 'Parcial'].includes(status)) continue;

    const tipoAnalise = String(r[6] || '').trim();
    const servico = String(r[7] || '').trim();
    const semAmostragem = tipoAnalise === 'S/ ANÁLISE' || servico === 'REC. S/ AMOSTRAGEM';

    const pontosArtur = Number(r[14]) || 0;
    const pontosBruno = Number(r[15]) || 0;
    const pontosCarlos = Number(r[16]) || 0;
    const pontosWillian = Number(r[17]) || 0;

    const samplerMap = [
      { name: 'ARTUR', pts: pontosArtur },
      { name: 'BRENO', pts: pontosBruno },
      { name: 'CARLOS', pts: pontosCarlos },
      { name: 'WILLIAN', pts: pontosWillian },
    ];
    const mainSampler = samplerMap.reduce((a, b) => a.pts >= b.pts ? a : b).name;
    const backupResp = String(r[23] || '').trim();
    const projeto = String(r[1] || '').trim();

    records.push({
      pedido: String(r[0] || ''),
      projeto,
      regiao: getRegiao(projeto),
      cliente,
      fazenda: normalizeName(String(r[3] || '').trim()),
      talhao: normalizeName(String(r[4] || '').trim()),
      safra: String(r[5] || '').trim(),
      tipoAnalise,
      servico,
      semAmostragem,
      areaProjeto: Number(r[8]) || 0,
      pontos020: Number(r[9]) || 0,
      pontos2040: Number(r[10]) || 0,
      totalPontos: Number(r[11]) || 0,
      dataLiberacao: excelDateToStr(r[12]),
      dataColeta: excelDateToStr(r[13]),
      amostrador: backupResp || (pontosArtur + pontosBruno + pontosCarlos + pontosWillian > 0 ? mainSampler : ''),
      pontosArtur,
      pontosBruno,
      pontosCarlos,
      pontosWillian,
      totalColetado: Number(r[20]) || 0,
      status: status as SamplingRecord['status'],
      areaOficial: Number(r[24]) || 0,
      dataEnvioLab: excelDateToStr(r[25]),
      dataEntregaLab: excelDateToStr(r[28]),
      // Geoprocessamento columns
      dataRecebimentoLaudos: excelDateToStr(r[29]),
      dataLancamentoResultados: excelDateToStr(r[31]),
      dataGeracaoEquacoes: excelDateToStr(r[33]),
      dataRecomendacoes: excelDateToStr(r[35]),
      observacoes: String(r[44] || '').trim(),
    });
  }

  return records;
}

// Helpers
export function getDaysAgo(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  return Math.floor((now.getTime() - d.getTime()) / 86400000);
}

export function getUrgencyLevel(record: SamplingRecord): 'critical' | 'high' | 'medium' | 'low' | null {
  if (record.status !== 'Pendente') return null;
  const days = getDaysAgo(record.dataLiberacao);
  if (days === null) return 'low';
  if (days >= 30) return 'critical';
  if (days >= 14) return 'high';
  if (days >= 7) return 'medium';
  return 'low';
}
