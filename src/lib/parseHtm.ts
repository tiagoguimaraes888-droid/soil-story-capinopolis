import { SoilRecord } from './parseXlsx';

function extractText(td: Element): string {
  return (td.textContent || '').replace(/\u00a0/g, '').trim();
}

function parseNum(s: string): number {
  if (!s || s === 'N/A' || s === '') return 0;
  const n = parseFloat(s.replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

export async function loadHtmData(): Promise<SoilRecord[]> {
  const response = await fetch('/data/relatorio_fertilidade_2026.htm');
  const html = await response.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const rows = doc.querySelectorAll('tr');

  const records: SoilRecord[] = [];
  let currentProdutor = '';
  let currentAno = '';
  let currentOperacao = '';
  let currentFazenda = '';
  let isDataSection = false;
  let is020 = false;

  rows.forEach((row) => {
    const cells = row.querySelectorAll('td');
    if (cells.length < 2) return;

    const cell0 = extractText(cells[0]);
    const cell1 = extractText(cells[1]);

    // Detect producer (bgcolor="#a6caf0" with "Produtor:")
    if (cell0.includes('Produtor:')) {
      currentProdutor = cell1.replace(/^\d+\s*-\s*/, '').trim().toUpperCase();
      isDataSection = false;
      return;
    }

    // Detect year
    if (cell0.includes('Ano:')) {
      currentAno = cell1;
      isDataSection = false;
      return;
    }

    // Detect operation
    if (cell0.includes('Opera')) {
      currentOperacao = cell1;
      is020 = currentOperacao.includes('0-20');
      isDataSection = false;
      return;
    }

    // Detect header row
    if (cell0 === 'Fazenda' && cell1 === 'Campo') {
      isDataSection = true;
      return;
    }

    // Skip sub-header/unit rows
    if (cell0 === '' && (cell1 === '' || cell1.includes('mmol') || cell1.includes('7,0') || cell1 === 'Totais')) return;
    if (cell1 === 'Totais') return;
    if (cell0 === '' && (cell1.includes('dio') || cell1.includes('nimo'))) return;

    // Skip empty/spacer rows
    if (cells.length >= 3 && extractText(cells[2]) === '' && extractText(cells[3] || cells[2]) === '') return;

    if (!isDataSection || !currentProdutor || !currentAno) return;

    // Get cell values
    const vals: string[] = [];
    cells.forEach(c => vals.push(extractText(c)));

    const fazendaVal = vals[0];
    const campo = vals[1];
    if (!campo || campo === 'Totais' || campo === '') return;

    if (fazendaVal) currentFazenda = fazendaVal.replace(/^\d+\s*-\s*/, '').trim();

    const num = (idx: number): number => parseNum(vals[idx] || '');

    // Check if this has actual data
    const hasNumericData = num(2) > 0 || num(5) > 0 || num(8) > 0;
    if (!hasNumericData) return;

    // For 0-20cm in HTM format:
    // 0,1: Fazenda, Campo
    // 2-4: CTC, 5-7: pH, 8-10: V%, 11-13: m%
    // 14-16: Ca/T, 17-19: Mg/T, 20-22: K/T, 23-25: K mg, 26-28: P
    // 29: Ca/Mg media, 30: Calcio media, 31-32: Ca/Mg min/max
    // 33-35: Magnesio, 36-38: H+Al, 39-41: Ca+Mg

    // For 20-40cm: similar but without H+Al, has Enxofre instead
    // We'll use the same column mapping as the XLSX parser where possible

    let record: SoilRecord;

    if (is020) {
      record = {
        produtor: currentProdutor,
        ano: currentAno,
        operacao: currentOperacao,
        fazenda: currentFazenda,
        campo,
        ctc_media: num(2), ctc_min: num(3), ctc_max: num(4),
        ph_media: num(5), ph_min: num(6), ph_max: num(7),
        v_media: num(8), v_min: num(9), v_max: num(10),
        m_media: num(11), m_min: num(12), m_max: num(13),
        ca_t_media: num(14), ca_t_min: num(15), ca_t_max: num(16),
        mg_t_media: num(17), mg_t_min: num(18), mg_t_max: num(19),
        k_t_media: num(20), k_t_min: num(21), k_t_max: num(22),
        k_mg_media: num(23), k_mg_min: num(24), k_mg_max: num(25),
        p_media: num(26), p_min: num(27), p_max: num(28),
        ca_mg_media: num(29), ca_mg_min: num(31), ca_mg_max: num(32),
        calcio_media: num(30), calcio_min: 0, calcio_max: 0,
        magnesio_media: num(33), magnesio_min: num(34), magnesio_max: num(35),
        h_al_media: num(36), h_al_min: num(37), h_al_max: num(38),
        enxofre_media: 0, enxofre_min: 0, enxofre_max: 0,
      };
    } else {
      // 20-40cm layout: CTC, pH, V, m, Ca/T, Mg/T, K/T, K mg, P, Enxofre, Calcio, Magnesio
      // No H+Al, Ca/Mg may differ
      record = {
        produtor: currentProdutor,
        ano: currentAno,
        operacao: currentOperacao,
        fazenda: currentFazenda,
        campo,
        ctc_media: num(2), ctc_min: num(3), ctc_max: num(4),
        ph_media: num(5), ph_min: num(6), ph_max: num(7),
        v_media: num(8), v_min: num(9), v_max: num(10),
        m_media: num(11), m_min: num(12), m_max: num(13),
        ca_t_media: num(14), ca_t_min: num(15), ca_t_max: num(16),
        mg_t_media: num(17), mg_t_min: num(18), mg_t_max: num(19),
        k_t_media: num(20), k_t_min: num(21), k_t_max: num(22),
        k_mg_media: num(23), k_mg_min: num(24), k_mg_max: num(25),
        p_media: num(26), p_min: num(27), p_max: num(28),
        ca_mg_media: 0, ca_mg_min: 0, ca_mg_max: 0,
        calcio_media: num(32), calcio_min: num(33), calcio_max: num(34),
        magnesio_media: num(35), magnesio_min: num(36), magnesio_max: num(37),
        h_al_media: 0, h_al_min: 0, h_al_max: 0,
        enxofre_media: num(29), enxofre_min: num(30), enxofre_max: num(31),
      };
    }

    records.push(record);
  });

  return records;
}
