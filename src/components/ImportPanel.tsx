import { useState, useRef } from 'react';
import { parseImportFile, appendImportedRecords, loadImportedRecords, clearImportedRecords, type ImportResult } from '@/lib/importSoilData';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Upload, AlertTriangle, CheckCircle2, Trash2, FileSpreadsheet, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  onImported?: () => void;
}

export function ImportPanel({ onImported }: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const existingCount = loadImportedRecords().length;

  const handleFile = async (file: File) => {
    setLoading(true);
    setResult(null);
    setFileName(file.name);
    try {
      const res = await parseImportFile(file);
      setResult(res);
    } catch (e: any) {
      toast.error('Erro ao processar arquivo: ' + (e?.message || e));
    } finally {
      setLoading(false);
    }
  };

  const handleImport = () => {
    if (!result || result.records.length === 0) return;
    appendImportedRecords(result.records);
    toast.success(`${result.records.length} registros importados. Recarregando dashboard...`);
    setResult(null);
    setFileName('');
    if (inputRef.current) inputRef.current.value = '';
    onImported?.();
    setTimeout(() => window.location.reload(), 600);
  };

  const handleClear = () => {
    if (!confirm('Remover todos os registros importados localmente?')) return;
    clearImportedRecords();
    toast.success('Registros importados removidos');
    setTimeout(() => window.location.reload(), 400);
  };

  const errors = result?.issues.filter(i => i.severity === 'error') ?? [];
  const warnings = result?.issues.filter(i => i.severity === 'warning') ?? [];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Upload className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold">Importar análises de solo</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Aceita planilhas <strong>.xlsx / .xls</strong>, arquivos <strong>.csv</strong> e relatórios <strong>.html / .htm</strong>.
              O arquivo deve conter colunas: <em>Cliente, Safra, Profundidade (0-20cm ou 20-40cm), Fazenda, Talhão</em> e os atributos
              (CTC, pH CaCl, V%, m%, H+Al, Ca/T, Mg/T, K/T, K mg/dm³, P resina, Ca/Mg, Cálcio, Magnésio, Enxofre) com sufixos <code>_media</code>, <code>_min</code>, <code>_max</code>.
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              A análise é feita antes da importação: linhas de totais/médios são descartadas, pH (3–9), V% (0–100) e profundidade são validados.
            </p>

            <div className="flex flex-wrap items-center gap-2 mt-3">
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.html,.htm"
                onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
                className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
              />
              {existingCount > 0 && (
                <Button variant="outline" size="sm" onClick={handleClear} className="ml-auto">
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  Limpar importados ({existingCount})
                </Button>
              )}
            </div>
          </div>
        </div>
      </Card>

      {loading && (
        <Card className="p-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Analisando "{fileName}"...
        </Card>
      )}

      {result && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">{fileName}</span>
            <Badge variant="outline" className="ml-2">{result.rawCount} linhas lidas</Badge>
            <Badge className="bg-green-600 hover:bg-green-700">{result.records.length} válidas</Badge>
            {errors.length > 0 && <Badge variant="destructive">{errors.length} erros</Badge>}
            {warnings.length > 0 && <Badge className="bg-amber-500 hover:bg-amber-600">{warnings.length} avisos</Badge>}
          </div>

          {result.issues.length > 0 && (
            <div className="max-h-64 overflow-auto border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Linha</TableHead>
                    <TableHead className="w-24">Tipo</TableHead>
                    <TableHead className="w-32">Campo</TableHead>
                    <TableHead>Mensagem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.issues.slice(0, 200).map((iss, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-xs">{iss.row}</TableCell>
                      <TableCell>
                        {iss.severity === 'error' ? (
                          <span className="text-xs text-destructive flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Erro</span>
                        ) : (
                          <span className="text-xs text-amber-600 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Aviso</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{iss.field ?? '—'}</TableCell>
                      <TableCell className="text-xs">{iss.message}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {result.issues.length > 200 && (
                <p className="text-xs text-muted-foreground p-2 text-center">…e mais {result.issues.length - 200} ocorrências</p>
              )}
            </div>
          )}

          {result.records.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground mb-2">Pré-visualização (primeiros 10 registros válidos):</p>
              <div className="max-h-64 overflow-auto border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Safra</TableHead>
                      <TableHead>Profund.</TableHead>
                      <TableHead>Fazenda</TableHead>
                      <TableHead>Talhão</TableHead>
                      <TableHead>pH</TableHead>
                      <TableHead>V%</TableHead>
                      <TableHead>CTC</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.records.slice(0, 10).map((r, i) => (
                      <TableRow key={i}>
                        <TableCell className="text-xs">{r.produtor}</TableCell>
                        <TableCell className="text-xs">{r.ano}</TableCell>
                        <TableCell className="text-xs">{r.operacao}</TableCell>
                        <TableCell className="text-xs">{r.fazenda}</TableCell>
                        <TableCell className="text-xs">{r.campo}</TableCell>
                        <TableCell className="text-xs">{r.ph_media || '—'}</TableCell>
                        <TableCell className="text-xs">{r.v_media || '—'}</TableCell>
                        <TableCell className="text-xs">{r.ctc_media || '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" size="sm" onClick={() => { setResult(null); setFileName(''); if (inputRef.current) inputRef.current.value=''; }}>
              Cancelar
            </Button>
            <Button size="sm" onClick={handleImport} disabled={result.records.length === 0}>
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Importar {result.records.length} registros
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
