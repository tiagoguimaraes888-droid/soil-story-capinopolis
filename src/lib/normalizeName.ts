/**
 * Normaliza nomes vindos dos relatórios:
 * - remove prefixos numéricos (ex: "0-", "01 -", "000 ")
 * - corrige mojibake comum
 * - remove pontos de interrogação e caracteres inválidos
 * - padroniza espaços
 */
export function normalizeName(raw: string): string {
  if (!raw) return '';

  let s = raw.trim();

  // Remove prefixos numéricos e zeros à esquerda usados como código
  s = s.replace(/^\d+\s*[-_.]\s*/, '');
  s = s.replace(/^0+\s+(?=\S)/, '');
  s = s.replace(/^0+(?=[A-Za-zÀ-ÿ])/, '');
  // Remove zeros à esquerda em nomes que começam com dígitos (ex: "001" -> "1")
  s = s.replace(/^0+(\d)/, '$1');

  // Correções comuns de codificação quebrada
  const replacements: Record<string, string> = {
    'Ã£': 'ã', 'Ã¡': 'á', 'Ã¢': 'â', 'Ã ': 'à',
    'Ãµ': 'õ', 'Ã³': 'ó', 'Ã´': 'ô', 'Ã²': 'ò',
    'Ã©': 'é', 'Ãª': 'ê', 'Ã¨': 'è',
    'Ã­': 'í', 'Ã®': 'î', 'Ã¬': 'ì',
    'Ãº': 'ú', 'Ã»': 'û', 'Ã¹': 'ù',
    'Ã§': 'ç', 'Ã‡': 'Ç',
    'â€“': '-', 'â€”': '-', 'â€"': '-',
    'â€œ': '"', 'â€': '"',
    'ï¿½': '',
    '\uFFFD': '',
  };

  for (const [broken, fixed] of Object.entries(replacements)) {
    s = s.split(broken).join(fixed);
  }

  // Remove resíduos de caracteres corrompidos
  s = s.replace(/[�?]+/g, ' ');

  // Padroniza separadores e espaços
  s = s.replace(/[._–—-]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();

  return s.toUpperCase();
}

/**
 * Chave canônica para comparação/deduplicação (sem acentos/pontuação)
 */
export function toCanonicalName(raw: string): string {
  const normalized = normalizeName(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return normalized;
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));

  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }

  return dp[a.length][b.length];
}

export function areProbablySameName(a: string, b: string): boolean {
  const ca = toCanonicalName(a).replace(/\s+/g, '');
  const cb = toCanonicalName(b).replace(/\s+/g, '');

  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if (ca.includes(cb) || cb.includes(ca)) return true;

  const distance = levenshteinDistance(ca, cb);
  const maxLen = Math.max(ca.length, cb.length);

  // Tolerância para ruído de codificação
  return distance <= 2 || distance / maxLen <= 0.22;
}

export function chooseBestDisplayName(a: string, b: string): string {
  const score = (name: string) => {
    let s = normalizeName(name);

    let quality = 0;
    quality += (s.match(/[ÁÀÂÃÉÊÍÓÔÕÚÇ]/g) || []).length * 2;
    quality += s.length;

    if (/[�ï¿½]/.test(name)) quality -= 8;
    if (/\?{2,}/.test(name)) quality -= 4;

    return quality;
  };

  return score(a) >= score(b) ? normalizeName(a) : normalizeName(b);
}
