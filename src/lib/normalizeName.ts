/**
 * Normalize names: remove leading numeric prefixes like "0-", "0 -", "01 - " etc.
 * Fix common encoding issues and uppercase everything.
 */
export function normalizeName(raw: string): string {
  if (!raw) return '';
  let s = raw.trim();
  
  // Remove leading digit prefixes: "0-", "0 - ", "01-", etc.
  s = s.replace(/^\d+\s*-\s*/, '');
  
  // Fix common mojibake / broken encoding patterns
  // These are ISO-8859-1 chars decoded as Windows-1252 or similar
  const replacements: Record<string, string> = {
    'Ã£': 'ã', 'Ã¡': 'á', 'Ã¢': 'â', 'Ã ': 'à',
    'Ãµ': 'õ', 'Ã³': 'ó', 'Ã´': 'ô', 'Ã²': 'ò',
    'Ã©': 'é', 'Ãª': 'ê', 'Ã¨': 'è',
    'Ã­': 'í', 'Ã®': 'î', 'Ã¬': 'ì',
    'Ãº': 'ú', 'Ã»': 'û', 'Ã¹': 'ù',
    'Ã§': 'ç',
    'Ã': 'Á', // standalone
    '\ufffd': '', // replacement character
  };
  
  for (const [broken, fixed] of Object.entries(replacements)) {
    s = s.split(broken).join(fixed);
  }
  
  // Remove any remaining replacement characters
  s = s.replace(/\uFFFD/g, '');
  
  return s.trim().toUpperCase();
}
