import { useEffect, useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tractor, Map as MapIcon, Layers, Image as ImageIcon, BarChart3, Sprout, Trash2, Upload, Lightbulb, AlertTriangle, Sparkles, Loader2, Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  farmsRepo, fieldsRepo, zonesRepo,
  LAYER_LABEL, type Farm, type Field, type MapImage,
  type MapLayerType, type ManagementZone,
} from '@/lib/zonasStorage';
import { mapsDb, compressImage, toMapImage, migrateLegacyMapsFromLocalStorage } from '@/lib/mapStorage';
import { suggestForMap, type FertilityContext } from '@/lib/mapSuggestions';
import { loadSoilData, type SoilRecord } from '@/lib/parseXlsx';
import { normalizeName, toCanonicalName } from '@/lib/normalizeName';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

export function AgroZonasDashboard() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [maps, setMaps] = useState<MapImage[]>([]);
  const [zones, setZones] = useState<ManagementZone[]>([]);
  const [soil, setSoil] = useState<SoilRecord[]>([]);

  const refreshLocal = () => {
    setFarms(farmsRepo.list());
    setFields(fieldsRepo.list());
    setZones(zonesRepo.list());
  };
  const refreshMaps = async () => {
    const all = await mapsDb.list();
    setMaps(all.map(toMapImage));
  };
  const refresh = async () => {
    refreshLocal();
    await refreshMaps();
  };

  useEffect(() => {
    (async () => {
      const migrated = await migrateLegacyMapsFromLocalStorage();
      if (migrated > 0) toast.success(`${migrated} mapa(s) migrado(s) para o novo armazenamento.`);
      refreshLocal();
      await refreshMaps();
    })();
    loadSoilData().then(setSoil);
  }, []);

  const removeFarmCascade = async (id: string) => {
    await mapsDb.removeByFarm(id);
    farmsRepo.remove(id);
    await refresh();
  };
  const removeFieldCascade = async (id: string) => {
    await mapsDb.removeByField(id);
    fieldsRepo.remove(id);
    await refresh();
  };

  return (
    <div className="bg-background">
      <main className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sprout className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">AgroZonas — Zonas de Manejo & Taxa Variável de Sementes</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Cadastre fazendas e talhões, importe prints de mapas (produtividade, NDVI, etc.), correlacione com a fertilidade
            do solo importada no módulo Fertilidade e defina zonas de manejo com prescrição de sementes (VRT).
          </p>
        </div>

        <Tabs defaultValue="cadastros" className="space-y-4">
          <TabsList className="bg-muted">
            <TabsTrigger value="cadastros"><Tractor className="h-3.5 w-3.5 mr-1" />Fazendas & Talhões</TabsTrigger>
            <TabsTrigger value="mapas"><ImageIcon className="h-3.5 w-3.5 mr-1" />Importar Mapas</TabsTrigger>
            <TabsTrigger value="correlacao"><BarChart3 className="h-3.5 w-3.5 mr-1" />Correlação</TabsTrigger>
            <TabsTrigger value="zonas"><Layers className="h-3.5 w-3.5 mr-1" />Zonas & VRT Sementes</TabsTrigger>
          </TabsList>

          <TabsContent value="cadastros" className="space-y-4">
            <CadastrosTab farms={farms} fields={fields} soil={soil} onChange={refresh}
              onRemoveFarm={removeFarmCascade} onRemoveField={removeFieldCascade} />
          </TabsContent>

          <TabsContent value="mapas" className="space-y-4">
            <MapasTab farms={farms} fields={fields} maps={maps} onChange={refresh} />
          </TabsContent>

          <TabsContent value="correlacao" className="space-y-4">
            <CorrelacaoTab farms={farms} fields={fields} maps={maps} soil={soil} />
          </TabsContent>

          <TabsContent value="zonas" className="space-y-4">
            <ZonasTab farms={farms} fields={fields} maps={maps} zones={zones} soil={soil} onChange={refresh} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

/* ---------- Tab: Cadastros (importa da Fertilidade) ---------- */
function CadastrosTab({
  farms, fields, soil, onChange, onRemoveFarm, onRemoveField,
}: { farms: Farm[]; fields: Field[]; soil: SoilRecord[]; onChange: () => void;
     onRemoveFarm: (id: string) => Promise<void> | void;
     onRemoveField: (id: string) => Promise<void> | void; }) {
  const [produtor, setProdutor] = useState<string>('');
  const [selectedFazendas, setSelectedFazendas] = useState<Set<string>>(new Set());
  const [selectedCampos, setSelectedCampos] = useState<Set<string>>(new Set()); // key: fazenda||campo

  const produtores = useMemo(
    () => Array.from(new Set(soil.map(r => r.produtor).filter(Boolean))).sort(),
    [soil]
  );

  const fazendasDoProdutor = useMemo(() => {
    if (!produtor) return [] as string[];
    return Array.from(new Set(
      soil.filter(r => r.produtor === produtor).map(r => r.fazenda).filter(Boolean)
    )).sort();
  }, [soil, produtor]);

  const camposPorFazenda = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!produtor) return map;
    for (const r of soil) {
      if (r.produtor !== produtor || !r.fazenda || !r.campo) continue;
      if (!selectedFazendas.has(r.fazenda)) continue;
      const arr = map.get(r.fazenda) ?? [];
      if (!arr.includes(r.campo)) arr.push(r.campo);
      map.set(r.fazenda, arr);
    }
    for (const arr of map.values()) arr.sort();
    return map;
  }, [soil, produtor, selectedFazendas]);

  const toggleFazenda = (faz: string) => {
    const next = new Set(selectedFazendas);
    if (next.has(faz)) next.delete(faz); else next.add(faz);
    setSelectedFazendas(next);
  };
  const toggleCampo = (faz: string, campo: string) => {
    const k = `${faz}||${campo}`;
    const next = new Set(selectedCampos);
    if (next.has(k)) next.delete(k); else next.add(k);
    setSelectedCampos(next);
  };

  // Dedupe key stored in Farm.notes so we don't recreate farms already imported.
  const farmKey = (prod: string, faz: string) => `tesa:${prod}::${toCanonicalName(faz)}`;

  function importarSelecionados() {
    if (!produtor) return toast.error('Selecione um produtor (cliente)');
    if (selectedFazendas.size === 0) return toast.error('Selecione ao menos uma fazenda');

    let createdFarms = 0;
    let createdFields = 0;

    // Ensure farms exist (match by canonical key in notes, fallback by canonical name)
    const farmIdByFaz = new Map<string, string>();
    for (const faz of selectedFazendas) {
      const key = farmKey(produtor, faz);
      const allFarms = farmsRepo.list();
      let farm =
        allFarms.find(f => f.notes === key) ??
        allFarms.find(f => toCanonicalName(f.name) === toCanonicalName(faz));
      if (!farm) {
        farm = farmsRepo.create({ name: normalizeName(faz), notes: key });
        createdFarms++;
      } else if (!farm.notes) {
        farmsRepo.update(farm.id, { notes: key });
      }
      farmIdByFaz.set(faz, farm.id);
    }

    // Create fields (only those checked, otherwise all campos of selected fazenda)
    const allFields = fieldsRepo.list();
    for (const faz of selectedFazendas) {
      const farmId = farmIdByFaz.get(faz)!;
      const allCampos = Array.from(new Set(
        soil.filter(r => r.produtor === produtor && r.fazenda === faz && r.campo).map(r => r.campo)
      ));
      const camposToAdd = allCampos.filter(c =>
        selectedCampos.size === 0 ? true : selectedCampos.has(`${faz}||${c}`)
      );
      for (const campo of camposToAdd) {
        const canon = toCanonicalName(campo);
        const exists = allFields.some(f => f.farmId === farmId && toCanonicalName(f.name) === canon);
        if (exists) continue;
        const created = fieldsRepo.create({ farmId, name: normalizeName(campo) });
        allFields.push(created);
        createdFields++;
      }
    }

    toast.success(`Importado: ${createdFarms} fazenda(s) e ${createdFields} talhão(ões)`);
    setSelectedFazendas(new Set());
    setSelectedCampos(new Set());
    onChange();
  }

  async function deduplicar() {
    const allFarms = farmsRepo.list();
    const allFields = fieldsRepo.list();
    const allZones = zonesRepo.list();

    // 1) Group farms by produtor+canonical name (or just canonical name when no produtor key)
    const farmKeyOf = (f: Farm) => {
      const prod = f.notes?.startsWith('tesa:') ? f.notes.replace('tesa:', '').split('::')[0] : '';
      return `${prod}||${toCanonicalName(f.name)}`;
    };
    const farmGroups = new Map<string, Farm[]>();
    for (const f of allFarms) {
      const k = farmKeyOf(f);
      const arr = farmGroups.get(k) ?? [];
      arr.push(f);
      farmGroups.set(k, arr);
    }
    const farmRemap = new Map<string, string>(); // oldId -> keeperId
    let mergedFarms = 0;
    for (const group of farmGroups.values()) {
      if (group.length < 2) continue;
      group.sort((a, b) => a.createdAt - b.createdAt);
      const keeper = group[0];
      // Normalize keeper name
      farmsRepo.update(keeper.id, { name: normalizeName(keeper.name) });
      for (const dup of group.slice(1)) {
        farmRemap.set(dup.id, keeper.id);
        mergedFarms++;
      }
    }
    // Apply farm remap: move fields and maps to keeper, then delete dup farms (without cascade)
    for (const f of allFields) {
      const tgt = farmRemap.get(f.farmId);
      if (tgt) fieldsRepo.update(f.id, { farmId: tgt });
    }
    for (const [oldId, newId] of farmRemap.entries()) {
      await mapsDb.reassignFarm(oldId, newId);
    }
    // Remove duplicate farms WITHOUT cascading (their children were reassigned)
    if (farmRemap.size > 0) {
      const remaining = farmsRepo.list().filter(f => !farmRemap.has(f.id));
      localStorage.setItem('tesa.zonas.farms', JSON.stringify(remaining));
    }

    // 2) Group fields by farmId + canonical name
    const freshFields = fieldsRepo.list();
    const fieldGroups = new Map<string, Field[]>();
    for (const f of freshFields) {
      const k = `${f.farmId}||${toCanonicalName(f.name)}`;
      const arr = fieldGroups.get(k) ?? [];
      arr.push(f);
      fieldGroups.set(k, arr);
    }
    const fieldRemap = new Map<string, { id: string; farmId: string }>();
    let mergedFields = 0;
    for (const group of fieldGroups.values()) {
      if (group.length < 2) continue;
      group.sort((a, b) => a.createdAt - b.createdAt);
      const keeper = group[0];
      fieldsRepo.update(keeper.id, { name: normalizeName(keeper.name) });
      for (const dup of group.slice(1)) {
        fieldRemap.set(dup.id, { id: keeper.id, farmId: keeper.farmId });
        mergedFields++;
      }
    }
    // Reassign maps
    for (const [oldId, target] of fieldRemap.entries()) {
      await mapsDb.reassignField(oldId, target.id, target.farmId);
    }
    // Reassign zones
    for (const z of allZones) {
      const tgt = fieldRemap.get(z.fieldId);
      if (tgt) zonesRepo.upsert({ ...z, fieldId: tgt.id });
    }
    // Remove duplicate fields without cascading
    if (fieldRemap.size > 0) {
      const remaining = fieldsRepo.list().filter(f => !fieldRemap.has(f.id));
      localStorage.setItem('tesa.zonas.fields', JSON.stringify(remaining));
    }

    // 3) Normalize remaining names
    for (const f of farmsRepo.list()) {
      const n = normalizeName(f.name);
      if (n !== f.name) farmsRepo.update(f.id, { name: n });
    }
    for (const f of fieldsRepo.list()) {
      const n = normalizeName(f.name);
      if (n !== f.name) fieldsRepo.update(f.id, { name: n });
    }

    toast.success(`Deduplicação concluída — ${mergedFarms} fazenda(s) e ${mergedFields} talhão(ões) mesclado(s).`);
    onChange();
  }

  function renomearFarm(f: Farm) {
    const novo = window.prompt('Novo nome da fazenda:', f.name);
    if (!novo || !novo.trim()) return;
    farmsRepo.update(f.id, { name: normalizeName(novo) });
    onChange();
  }
  function renomearField(f: Field) {
    const novo = window.prompt('Novo nome do talhão:', f.name);
    if (!novo || !novo.trim()) return;
    fieldsRepo.update(f.id, { name: normalizeName(novo) });
    onChange();
  }

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Importar fazendas e talhões da Fertilidade do Solo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Cliente / Produtor</Label>
            <Select value={produtor} onValueChange={(v) => { setProdutor(v); setSelectedFazendas(new Set()); setSelectedCampos(new Set()); }}>
              <SelectTrigger><SelectValue placeholder={produtores.length ? 'Selecione um produtor' : 'Carregando dados de fertilidade...'} /></SelectTrigger>
              <SelectContent className="max-h-72">
                {produtores.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              {produtores.length} produtores disponíveis a partir dos dados importados.
            </p>
          </div>

          {produtor && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label>Fazendas de {produtor}</Label>
                <button
                  type="button"
                  className="text-[11px] text-primary hover:underline"
                  onClick={() => setSelectedFazendas(
                    selectedFazendas.size === fazendasDoProdutor.length ? new Set() : new Set(fazendasDoProdutor)
                  )}
                >
                  {selectedFazendas.size === fazendasDoProdutor.length ? 'Limpar' : 'Selecionar todas'}
                </button>
              </div>
              <div className="border border-border rounded-md p-2 max-h-48 overflow-auto space-y-1">
                {fazendasDoProdutor.map(faz => (
                  <label key={faz} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox checked={selectedFazendas.has(faz)} onCheckedChange={() => toggleFazenda(faz)} />
                    <span>{faz}</span>
                  </label>
                ))}
                {fazendasDoProdutor.length === 0 && <p className="text-xs text-muted-foreground">Sem fazendas para este produtor.</p>}
              </div>
            </div>
          )}

          {selectedFazendas.size > 0 && (
            <div>
              <Label>Talhões (opcional — deixe vazio para importar todos)</Label>
              <div className="border border-border rounded-md p-2 max-h-56 overflow-auto space-y-2">
                {Array.from(selectedFazendas).sort().map(faz => {
                  const campos = camposPorFazenda.get(faz) ?? [];
                  return (
                    <div key={faz}>
                      <p className="text-xs font-semibold mb-1">{faz}</p>
                      <div className="grid grid-cols-2 gap-1 pl-2">
                        {campos.map(c => {
                          const k = `${faz}||${c}`;
                          return (
                            <label key={k} className="flex items-center gap-2 text-xs cursor-pointer">
                              <Checkbox checked={selectedCampos.has(k)} onCheckedChange={() => toggleCampo(faz, c)} />
                              <span className="truncate">{c}</span>
                            </label>
                          );
                        })}
                        {campos.length === 0 && <p className="text-[11px] text-muted-foreground">—</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <Button size="sm" onClick={importarSelecionados} disabled={!produtor || selectedFazendas.size === 0}>
            Importar selecionados
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">Cadastrados</CardTitle>
          <Button variant="outline" size="sm" onClick={deduplicar} title="Mescla fazendas/talhões duplicados e preserva os mapas importados">
            Deduplicar &amp; normalizar
          </Button>
        </CardHeader>
        <CardContent>
          <p className="text-xs font-semibold mb-2">Fazendas ({farms.length})</p>
          <ul className="divide-y divide-border max-h-40 overflow-auto mb-3">
            {farms.map(f => (
              <li key={f.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  <strong>{f.name}</strong>{' '}
                  {f.notes?.startsWith('tesa:') && (
                    <span className="text-[10px] text-muted-foreground">· {f.notes.replace('tesa:', '').split('::')[0]}</span>
                  )}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => renomearFarm(f)}>Renomear</Button>
                  <Button variant="ghost" size="icon" onClick={() => onRemoveFarm(f.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </li>
            ))}
            {farms.length === 0 && <li className="text-xs text-muted-foreground py-3">Nenhuma fazenda importada.</li>}
          </ul>

          <p className="text-xs font-semibold mb-2">Talhões ({fields.length})</p>
          <ul className="divide-y divide-border max-h-56 overflow-auto">
            {fields.map(f => {
              const farm = farms.find(x => x.id === f.farmId);
              return (
                <li key={f.id} className="flex items-center justify-between py-2 text-sm">
                  <span><strong>{f.name}</strong> <span className="text-muted-foreground">· {farm?.name ?? '—'}</span></span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => renomearField(f)}>Renomear</Button>
                    <Button variant="ghost" size="icon" onClick={() => onRemoveField(f.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              );
            })}
            {fields.length === 0 && <li className="text-xs text-muted-foreground py-3">Nenhum talhão.</li>}
          </ul>
          <p className="text-[11px] text-muted-foreground mt-2">
            "Deduplicar" mescla fazendas/talhões com nomes equivalentes (ignorando acentos, espaços e maiúsculas) e
            <strong> preserva todos os mapas e zonas</strong> — sem apagar nada que você já importou.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------- Tab: Mapas ---------- */
function MapasTab({ farms, fields, maps, onChange }: { farms: Farm[]; fields: Field[]; maps: MapImage[]; onChange: () => void }) {
  const [fieldId, setFieldId] = useState('');
  const [layerType, setLayerType] = useState<MapLayerType>('produtividade');
  const [name, setName] = useState('');
  const [year, setYear] = useState<string>(String(new Date().getFullYear()));
  const [source, setSource] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const fieldOptions = useMemo(() => {
    return fields
      .map(f => {
        const farm = farms.find(x => x.id === f.farmId);
        return { id: f.id, farmName: farm?.name ?? '—', fieldName: f.name, label: `${farm?.name ?? '—'} / ${f.name}` };
      })
      .sort((a, b) => a.farmName.localeCompare(b.farmName) || a.fieldName.localeCompare(b.fieldName));
  }, [fields, farms]);

  // Filtros da galeria (mantém os mapas SEPARADOS por fazenda/talhão)
  const [filterFarmId, setFilterFarmId] = useState<string>('all');
  const [filterFieldId, setFilterFieldId] = useState<string>('all');

  const farmsSorted = useMemo(
    () => [...farms].sort((a, b) => a.name.localeCompare(b.name)),
    [farms],
  );

  const filteredMaps = useMemo(() => {
    return maps.filter(m => {
      if (filterFarmId !== 'all' && m.farmId !== filterFarmId) return false;
      if (filterFieldId !== 'all' && m.fieldId !== filterFieldId) return false;
      return true;
    });
  }, [maps, filterFarmId, filterFieldId]);

  // Agrupa por Fazenda -> Talhão (sem misturar talhões diferentes)
  const groupedMaps = useMemo(() => {
    const byFarm = new Map<string, Map<string, MapImage[]>>();
    for (const m of filteredMaps) {
      const byField = byFarm.get(m.farmId) ?? new Map<string, MapImage[]>();
      const arr = byField.get(m.fieldId) ?? [];
      arr.push(m);
      byField.set(m.fieldId, arr);
      byFarm.set(m.farmId, byField);
    }
    const out: Array<{
      farm: Farm | undefined;
      groups: Array<{ field: Field | undefined; items: MapImage[] }>;
    }> = [];
    for (const [farmId, byField] of byFarm.entries()) {
      const farm = farms.find(f => f.id === farmId);
      const groups: Array<{ field: Field | undefined; items: MapImage[] }> = [];
      for (const [fId, items] of byField.entries()) {
        const field = fields.find(f => f.id === fId);
        items.sort((a, b) => b.createdAt - a.createdAt);
        groups.push({ field, items });
      }
      groups.sort((a, b) => (a.field?.name ?? '').localeCompare(b.field?.name ?? ''));
      out.push({ farm, groups });
    }
    out.sort((a, b) => (a.farm?.name ?? '').localeCompare(b.farm?.name ?? ''));
    return out;
  }, [filteredMaps, farms, fields]);

  const fieldsOfFilterFarm = useMemo(() => {
    if (filterFarmId === 'all') return [] as Field[];
    return fields
      .filter(f => f.farmId === filterFarmId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [fields, filterFarmId]);

  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function handleImport() {
    if (!fieldId) return toast.error('Selecione o talhão');
    if (files.length === 0) return toast.error('Selecione 1 ou mais arquivos de imagem');
    const field = fields.find(f => f.id === fieldId)!;
    setImporting(true);
    setProgress({ done: 0, total: files.length });
    let ok = 0, fail = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        if (!file.type.startsWith('image/')) { toast.error(`"${file.name}" não é imagem.`); fail++; continue; }
        const { blob, width, height, mime } = await compressImage(file, { maxDim: 1800, quality: 0.82 });
        await mapsDb.create({
          fieldId,
          farmId: field.farmId,
          layerType,
          name: name.trim() || file.name.replace(/\.[^.]+$/, ''),
          year: year ? Number(year) : undefined,
          source: source.trim() || undefined,
          blob, mime, width, height, bytes: blob.size,
        });
        ok++;
      } catch (e) {
        console.error('Falha ao importar', file.name, e);
        toast.error(`Falha em "${file.name}": ${(e as Error).message}`);
        fail++;
      }
      setProgress({ done: i + 1, total: files.length });
    }
    setImporting(false);
    setProgress(null);
    if (ok) toast.success(`${ok} mapa(s) importado(s)${fail ? ` · ${fail} falha(s)` : ''}`);
    setFiles([]); setName('');
    await onChange();
  }


  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Upload className="h-4 w-4" />Importar print de mapa</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Talhão</Label>
            <Select value={fieldId} onValueChange={setFieldId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{fieldOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Tipo de camada</Label>
              <Select value={layerType} onValueChange={v => setLayerType(v as MapLayerType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(LAYER_LABEL) as MapLayerType[]).map(k => (
                    <SelectItem key={k} value={k}>{LAYER_LABEL[k]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Safra/Ano</Label><Input value={year} onChange={e => setYear(e.target.value)} /></div>
            <div className="col-span-2"><Label>Nome (opcional)</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="ex.: NDVI - Floração 22/23" /></div>
            <div className="col-span-2"><Label>Fonte (opcional)</Label><Input value={source} onChange={e => setSource(e.target.value)} placeholder="ex.: Sentinel-2, John Deere Op Center" /></div>
            <div className="col-span-2">
              <Label>Arquivos (PNG/JPG)</Label>
              <Input type="file" multiple accept="image/*" onChange={e => setFiles(Array.from(e.target.files ?? []))} />
              {files.length > 0 && <p className="text-xs text-muted-foreground mt-1">{files.length} arquivo(s) selecionado(s)</p>}
            </div>
          </div>
          <Button size="sm" onClick={handleImport} disabled={importing}>
            {importing ? `Importando ${progress?.done ?? 0}/${progress?.total ?? files.length}…` : 'Importar mapas'}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Imagens são automaticamente redimensionadas (máx. 1800px) e comprimidas para JPEG ~82% de qualidade,
            e salvas no armazenamento local (IndexedDB) — sem limite prático de tamanho.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Mapas importados ({maps.length})</CardTitle>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <Label className="text-[11px]">Filtrar fazenda</Label>
              <Select
                value={filterFarmId}
                onValueChange={v => { setFilterFarmId(v); setFilterFieldId('all'); }}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as fazendas</SelectItem>
                  {farmsSorted.map(f => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Filtrar talhão</Label>
              <Select
                value={filterFieldId}
                onValueChange={setFilterFieldId}
                disabled={filterFarmId === 'all'}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os talhões</SelectItem>
                  {fieldsOfFilterFarm.map(f => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4 max-h-[560px] overflow-auto pr-1">
            {groupedMaps.map(({ farm, groups }) => (
              <div key={farm?.id ?? 'sem-fazenda'} className="space-y-2">
                <div className="flex items-center gap-2 sticky top-0 bg-card/95 backdrop-blur py-1 z-10">
                  <Tractor className="h-3.5 w-3.5 text-primary" />
                  <h4 className="text-xs font-semibold">{farm?.name ?? 'Fazenda removida'}</h4>
                  <Badge variant="outline" className="text-[10px]">
                    {groups.reduce((a, g) => a + g.items.length, 0)} mapa(s)
                  </Badge>
                </div>
                {groups.map(({ field, items }) => (
                  <div key={field?.id ?? 'sem-talhao'} className="rounded-md border border-border/60 p-2 bg-muted/30">
                    <div className="flex items-center gap-2 mb-2">
                      <MapIcon className="h-3 w-3 text-muted-foreground" />
                      <p className="text-[11px] font-medium">{field?.name ?? 'Talhão removido'}</p>
                      <Badge variant="secondary" className="text-[10px]">{items.length}</Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {items.map(m => (
                        <div key={m.id} className="border border-border rounded-md overflow-hidden bg-card">
                          <img src={m.dataUrl} alt={m.name} className="w-full h-28 object-cover" />
                          <div className="p-2 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold truncate">{m.name}</p>
                              <Button variant="ghost" size="icon" className="h-6 w-6"
                                onClick={async () => { await mapsDb.remove(m.id); await onChange(); }}>
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="secondary" className="text-[10px]">{LAYER_LABEL[m.layerType]}</Badge>
                              {m.year && <Badge variant="outline" className="text-[10px]">{m.year}</Badge>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
            {groupedMaps.length === 0 && (
              <p className="text-xs text-muted-foreground py-6 text-center">
                {maps.length === 0 ? 'Nenhum mapa importado ainda.' : 'Nenhum mapa para o filtro selecionado.'}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------- Tab: Correlação ---------- */
function CorrelacaoTab({ farms, fields, maps, soil }: { farms: Farm[]; fields: Field[]; maps: MapImage[]; soil: SoilRecord[] }) {
  const [fieldId, setFieldId] = useState('');
  const [produtorMatch, setProdutorMatch] = useState('');

  const fieldOptions = fields.map(f => {
    const farm = farms.find(x => x.id === f.farmId);
    return { id: f.id, label: `${farm?.name ?? '—'} / ${f.name}` };
  });

  const fieldMaps = useMemo(() => maps.filter(m => m.fieldId === fieldId), [maps, fieldId]);

  // Auto-suggest producer match from fertility data based on farm name
  const producers = useMemo(() => Array.from(new Set(soil.map(r => r.produtor))).sort(), [soil]);

  useEffect(() => {
    if (!fieldId) return;
    const field = fields.find(f => f.id === fieldId);
    const farm = farms.find(f => f.id === field?.farmId);
    if (!farm) return;
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const candidate = producers.find(p => norm(p).includes(norm(farm.name)) || norm(farm.name).includes(norm(p)));
    if (candidate) setProdutorMatch(candidate);
  }, [fieldId, fields, farms, producers]);

  // Aggregate fertility for matched producer (latest year, 0-20cm)
  const fertilitySummary = useMemo(() => {
    if (!produtorMatch) return null;
    const recs = soil.filter(r => r.produtor === produtorMatch && r.operacao.includes('0-20'));
    if (recs.length === 0) return null;
    const years = Array.from(new Set(recs.map(r => r.ano))).sort();
    const latest = years[years.length - 1];
    const latestRecs = recs.filter(r => r.ano === latest);
    const avg = (k: keyof SoilRecord) => {
      const v = latestRecs.map(r => Number(r[k])).filter(x => x > 0);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
    };
    return {
      ano: latest,
      count: latestRecs.length,
      ph: avg('ph_media'),
      ctc: avg('ctc_media'),
      v: avg('v_media'),
      m: avg('m_media'),
      p: avg('p_media'),
      k: avg('k_mg_media'),
      ca: avg('calcio_media'),
      mg: avg('magnesio_media'),
    };
  }, [soil, produtorMatch]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-sm">Selecione talhão e produtor (Fertilidade)</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-3">
          <div>
            <Label>Talhão</Label>
            <Select value={fieldId} onValueChange={setFieldId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{fieldOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Produtor correspondente (dados de fertilidade)</Label>
            <Select value={produtorMatch} onValueChange={setProdutorMatch}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{producers.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="visao" className="space-y-4">
        <TabsList className="bg-muted">
          <TabsTrigger value="visao"><MapIcon className="h-3.5 w-3.5 mr-1" />Visão lado-a-lado</TabsTrigger>
          <TabsTrigger value="sugestoes"><Lightbulb className="h-3.5 w-3.5 mr-1" />Sugestões agronômicas (VRT)</TabsTrigger>
          <TabsTrigger value="ia"><Sparkles className="h-3.5 w-3.5 mr-1" />Análise IA das manchas</TabsTrigger>
        </TabsList>

        <TabsContent value="visao" className="space-y-4">
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-sm">Mapas do talhão ({fieldMaps.length})</CardTitle></CardHeader>
              <CardContent>
                {fieldMaps.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">Importe mapas para este talhão na aba "Importar Mapas".</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {fieldMaps.map(m => (
                      <div key={m.id} className="border border-border rounded-md overflow-hidden">
                        <img src={m.dataUrl} alt={m.name} className="w-full h-56 object-contain bg-muted" loading="lazy" />
                        <div className="p-2">
                          <p className="text-xs font-semibold">{m.name}</p>
                          <div className="flex gap-1 mt-1">
                            <Badge variant="secondary" className="text-[10px]">{LAYER_LABEL[m.layerType]}</Badge>
                            {m.year && <Badge variant="outline" className="text-[10px]">{m.year}</Badge>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-sm">Fertilidade — resumo {fertilitySummary ? `(${fertilitySummary.ano})` : ''}</CardTitle></CardHeader>
              <CardContent>
                {!fertilitySummary ? (
                  <p className="text-xs text-muted-foreground py-6">Selecione um produtor para ver o resumo de 0-20 cm.</p>
                ) : (
                  <div className="space-y-2 text-sm">
                    <Row label="pH" value={fertilitySummary.ph.toFixed(2)} status={fertilitySummary.ph < 5.2 ? 'low' : fertilitySummary.ph > 6.5 ? 'high' : 'ok'} />
                    <Row label="CTC (cmolc/dm³)" value={fertilitySummary.ctc.toFixed(1)} status={fertilitySummary.ctc < 6 ? 'low' : 'ok'} />
                    <Row label="V%" value={`${fertilitySummary.v.toFixed(0)}%`} status={fertilitySummary.v < 50 ? 'low' : 'ok'} />
                    <Row label="m% (sat. Al)" value={`${fertilitySummary.m.toFixed(0)}%`} status={fertilitySummary.m > 10 ? 'high' : 'ok'} />
                    <Row label="P (mg/dm³)" value={fertilitySummary.p.toFixed(1)} status={fertilitySummary.p < 10 ? 'low' : 'ok'} />
                    <Row label="K (mg/dm³)" value={fertilitySummary.k.toFixed(1)} status={fertilitySummary.k < 60 ? 'low' : 'ok'} />
                    <Row label="Ca (cmolc/dm³)" value={fertilitySummary.ca.toFixed(2)} />
                    <Row label="Mg (cmolc/dm³)" value={fertilitySummary.mg.toFixed(2)} />
                    <p className="text-[11px] text-muted-foreground mt-3">{fertilitySummary.count} amostra(s) na profundidade 0-20cm.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="sugestoes" className="space-y-4">
          <SuggestionsPanel maps={fieldMaps} fert={fertilitySummary as FertilityContext | null} />
        </TabsContent>

        <TabsContent value="ia" className="space-y-4">
          <AIAnalysisPanel
            fieldName={fields.find(f => f.id === fieldId)?.name ?? ''}
            maps={fieldMaps}
            fert={fertilitySummary as FertilityContext | null}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------- AI Analysis Panel (vision + zone map generation) ---------- */
function AIAnalysisPanel({ fieldName, maps, fert }: { fieldName: string; maps: MapImage[]; fert: FertilityContext | null }) {
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [zoneImage, setZoneImage] = useState<string | null>(null);

  async function urlToDataUrl(url: string): Promise<string> {
    if (url.startsWith('data:')) return url;
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }

  const run = async () => {
    if (maps.length === 0) { toast.error('Importe mapas deste talhão antes.'); return; }
    setLoading(true); setAnalysis(null); setZoneImage(null);
    try {
      const payloadMaps = await Promise.all(maps.slice(0, 6).map(async m => ({
        name: m.name,
        layerType: m.layerType,
        layerLabel: LAYER_LABEL[m.layerType],
        year: m.year,
        dataUrl: await urlToDataUrl(m.dataUrl),
      })));

      // Run analysis and image generation in PARALLEL as separate invocations
      // to stay under the 150s edge-function idle timeout (each call is independent).
      const analysisPromise = supabase.functions.invoke('analyze-zones', {
        body: { fieldName, maps: payloadMaps, fertility: fert, mode: 'analysis' },
      }).then(({ data, error }) => {
        if (error) throw error;
        if ((data as any)?.error) throw new Error((data as any).error);
        setAnalysis((data as any).analysis);
        toast.success('Análise agronômica concluída.');
      }).catch((e: any) => {
        toast.error(e?.message ?? 'Falha na análise agronômica.');
      });

      // Image gen is the slow part: send only up to 3 maps as references.
      const zonePromise = supabase.functions.invoke('analyze-zones', {
        body: {
          fieldName,
          maps: payloadMaps.slice(0, 3),
          fertility: fert,
          mode: 'zone_map',
        },
      }).then(({ data, error }) => {
        if (error) throw error;
        if ((data as any)?.error) throw new Error((data as any).error);
        if ((data as any).zoneImage) {
          setZoneImage((data as any).zoneImage);
          toast.success('Mapa de zonas gerado.');
        }
      }).catch((e: any) => {
        toast.error(e?.message ?? 'Falha ao gerar mapa de zonas.');
      });

      await Promise.allSettled([analysisPromise, zonePromise]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="py-4 flex items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            A IA vai examinar até 6 mapas do talhão, avaliar coerência das manchas, sugerir os atributos mais correlacionados para gerar zonas e produzir um mapa-rascunho de zonas de manejo (3 classes).
          </div>
          <Button onClick={run} disabled={loading || maps.length === 0}>
            {loading ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Analisando…</> : <><Sparkles className="h-4 w-4 mr-1" />Rodar análise</>}
          </Button>
        </CardContent>
      </Card>

      {analysis && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Lightbulb className="h-4 w-4 text-primary" />Recomendação de zoneamento</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {analysis.resumo && <p className="leading-relaxed">{analysis.resumo}</p>}
              {analysis.drivers_recomendados && (
                <div className="rounded-md border border-primary/30 bg-primary/5 p-2">
                  <p className="font-semibold mb-1">Use estes atributos como driver das zonas:</p>
                  <p><span className="font-semibold">Primário:</span> {analysis.drivers_recomendados.primario}</p>
                  {analysis.drivers_recomendados.secundario && (
                    <p><span className="font-semibold">Secundário:</span> {analysis.drivers_recomendados.secundario}</p>
                  )}
                  <p className="text-muted-foreground mt-1">{analysis.drivers_recomendados.justificativa}</p>
                </div>
              )}
              {analysis.vrt_sugerido && (
                <div>
                  <p className="font-semibold mb-1">VRT sugerido (variação % sobre população base)</p>
                  <div className="grid grid-cols-3 gap-2">
                    <FactorBox label="BAIXA" value={1 + (analysis.vrt_sugerido.baixa_pct ?? 0) / 100} tone="amber" />
                    <FactorBox label="MÉDIA" value={1 + (analysis.vrt_sugerido.media_pct ?? 0) / 100} tone="primary" />
                    <FactorBox label="ALTA" value={1 + (analysis.vrt_sugerido.alta_pct ?? 0) / 100} tone="green" />
                  </div>
                  {analysis.vrt_sugerido.comentario && <p className="text-muted-foreground mt-2">{analysis.vrt_sugerido.comentario}</p>}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Coerência das manchas e correlações</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {Array.isArray(analysis.coerencia) && analysis.coerencia.length > 0 && (
                <div>
                  <p className="font-semibold mb-1">Coerência por mapa</p>
                  <ul className="space-y-1">
                    {analysis.coerencia.map((c: any, i: number) => (
                      <li key={i} className="flex gap-2">
                        <Badge variant={c.coerente ? 'default' : 'secondary'} className="text-[10px] shrink-0">
                          {c.coerente ? 'COERENTE' : 'REVISAR'}
                        </Badge>
                        <span><span className="font-semibold">{c.mapa}:</span> {c.observacao}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {Array.isArray(analysis.correlacoes) && analysis.correlacoes.length > 0 && (
                <div>
                  <p className="font-semibold mb-1">Correlações observadas</p>
                  <ul className="space-y-1">
                    {analysis.correlacoes.map((c: any, i: number) => (
                      <li key={i} className="flex gap-2">
                        <Badge variant="outline" className="text-[10px] shrink-0 uppercase">{c.forca}</Badge>
                        <span><span className="font-semibold">{c.par}:</span> {c.justificativa}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {Array.isArray(analysis.cuidados) && analysis.cuidados.length > 0 && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2">
                  <p className="font-semibold text-amber-700 flex items-center gap-1 mb-1">
                    <AlertTriangle className="h-3 w-3" />Cuidados
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-amber-700/90">
                    {analysis.cuidados.map((c: string, i: number) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {zoneImage && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Mapa-rascunho de zonas de manejo (sugestão IA)</CardTitle>
              <a href={zoneImage} download={`zonas-${fieldName || 'talhao'}.png`}>
                <Button variant="outline" size="sm"><Download className="h-3.5 w-3.5 mr-1" />Baixar</Button>
              </a>
            </div>
          </CardHeader>
          <CardContent>
            <img src={zoneImage} alt="Mapa de zonas sugerido" className="w-full max-h-[600px] object-contain bg-muted rounded-md border border-border" />
            <p className="text-[11px] text-muted-foreground mt-2">
              Imagem gerada por IA a partir dos mapas importados — use como referência visual; valide com agrônomo antes da prescrição final.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SuggestionsPanel({ maps, fert }: { maps: MapImage[]; fert: FertilityContext | null }) {
  if (maps.length === 0) {
    return (
      <Card><CardContent className="py-8 text-center text-xs text-muted-foreground">
        Selecione um talhão com mapas importados para ver sugestões de VRT por camada.
      </CardContent></Card>
    );
  }
  return (
    <div className="grid md:grid-cols-2 gap-4">
      {maps.map(m => {
        const s = suggestForMap(m, fert);
        return (
          <Card key={m.id}>
            <CardHeader className="pb-2">
              <div className="flex items-start gap-3">
                <img src={m.dataUrl} alt={m.name} className="w-20 h-20 object-cover rounded-md border border-border" loading="lazy" />
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-primary" />{s.title}
                  </CardTitle>
                  <p className="text-[11px] text-muted-foreground truncate mt-1">{m.name}</p>
                  <div className="flex gap-1 mt-1 flex-wrap">
                    <Badge variant="secondary" className="text-[10px]">{LAYER_LABEL[m.layerType]}</Badge>
                    {m.year && <Badge variant="outline" className="text-[10px]">{m.year}</Badge>}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <p className="font-semibold mb-1">Racional agronômico</p>
                <p className="text-muted-foreground leading-relaxed">{s.rationale}</p>
              </div>
              <div>
                <p className="font-semibold mb-1">Regra de taxa variável</p>
                <p className="text-muted-foreground leading-relaxed">{s.vrtRule}</p>
              </div>
              <div>
                <p className="font-semibold mb-1">Fatores sugeridos (multiplicar pela população base)</p>
                <div className="grid grid-cols-3 gap-2">
                  <FactorBox label="BAIXA" value={s.factors.low} tone="amber" />
                  <FactorBox label="MÉDIA" value={s.factors.mid} tone="primary" />
                  <FactorBox label="ALTA" value={s.factors.high} tone="green" />
                </div>
                {s.basePopulationHint && (
                  <p className="text-[11px] text-muted-foreground mt-2">{s.basePopulationHint}</p>
                )}
              </div>
              {s.cautions && s.cautions.length > 0 && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-2">
                  <p className="font-semibold text-amber-700 flex items-center gap-1 mb-1">
                    <AlertTriangle className="h-3 w-3" />Atenção
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-amber-700/90">
                    {s.cautions.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function FactorBox({ label, value, tone }: { label: string; value: number; tone: 'amber' | 'primary' | 'green' }) {
  const cls = tone === 'amber'
    ? 'bg-amber-500/10 text-amber-700'
    : tone === 'green'
      ? 'bg-green-600/10 text-green-700'
      : 'bg-primary/10 text-primary';
  return (
    <div className={`rounded-md p-2 ${cls}`}>
      <p className="text-[10px] font-semibold uppercase">{label}</p>
      <p className="text-sm font-mono mt-1">{value.toFixed(2)}x</p>
      <p className="text-[10px] text-muted-foreground">{((value - 1) * 100).toFixed(0)}%</p>
    </div>
  );
}

function Row({ label, value, status }: { label: string; value: string; status?: 'low' | 'ok' | 'high' }) {
  const color = status === 'low' ? 'text-amber-600' : status === 'high' ? 'text-red-600' : 'text-foreground';
  return (
    <div className="flex justify-between border-b border-border/50 pb-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className={`font-mono text-xs ${color}`}>{value}</span>
    </div>
  );
}

/* ---------- Tab: Zonas & VRT ---------- */
function ZonasTab({ farms, fields, maps, zones, soil, onChange }:
  { farms: Farm[]; fields: Field[]; maps: MapImage[]; zones: ManagementZone[]; soil: SoilRecord[]; onChange: () => void }) {
  const [fieldId, setFieldId] = useState('');
  const [name, setName] = useState('Zoneamento padrão');
  const [basePop, setBasePop] = useState('320000');
  const [low, setLow] = useState('0.85');
  const [mid, setMid] = useState('1.00');
  const [high, setHigh] = useState('1.15');
  const [driver, setDriver] = useState('Produtividade + CTC');

  const fieldOptions = fields.map(f => {
    const farm = farms.find(x => x.id === f.farmId);
    return { id: f.id, label: `${farm?.name ?? '—'} / ${f.name}`, areaHa: f.areaHa };
  });

  const fieldZones = zones.filter(z => z.fieldId === fieldId);
  const fieldMaps = maps.filter(m => m.fieldId === fieldId);

  function save() {
    if (!fieldId) return toast.error('Selecione o talhão');
    zonesRepo.upsert({
      fieldId, name,
      basePopulation: Number(basePop),
      lowFactor: Number(low),
      midFactor: Number(mid),
      highFactor: Number(high),
      driver,
    });
    toast.success('Zoneamento salvo');
    onChange();
  }

  const selected = fields.find(f => f.id === fieldId);
  const area = selected?.areaHa ?? 0;
  const pop = Number(basePop) || 0;

  const prescription = useMemo(() => {
    if (!area) return null;
    // assume equal-thirds split between zones if no other info
    const lowArea = area / 3, midArea = area / 3, highArea = area / 3;
    const lowSeeds = lowArea * pop * Number(low);
    const midSeeds = midArea * pop * Number(mid);
    const highSeeds = highArea * pop * Number(high);
    return {
      lowArea, midArea, highArea,
      lowSeeds, midSeeds, highSeeds,
      total: lowSeeds + midSeeds + highSeeds,
      uniformTotal: area * pop,
    };
  }, [area, pop, low, mid, high]);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader><CardTitle className="text-sm">Definir zonas de manejo (3 classes)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Talhão</Label>
            <Select value={fieldId} onValueChange={setFieldId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{fieldOptions.map(o => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
            {selected && <p className="text-[11px] text-muted-foreground mt-1">Área: {area || '—'} ha · {fieldMaps.length} mapa(s) importado(s)</p>}
          </div>
          <div><Label>Nome do zoneamento</Label><Input value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>População base (sem/ha)</Label><Input type="number" value={basePop} onChange={e => setBasePop(e.target.value)} /></div>
            <div><Label>Driver / camadas usadas</Label><Input value={driver} onChange={e => setDriver(e.target.value)} /></div>
            <div><Label>Fator zona BAIXA</Label><Input type="number" step="0.01" value={low} onChange={e => setLow(e.target.value)} /></div>
            <div><Label>Fator zona MÉDIA</Label><Input type="number" step="0.01" value={mid} onChange={e => setMid(e.target.value)} /></div>
            <div><Label>Fator zona ALTA</Label><Input type="number" step="0.01" value={high} onChange={e => setHigh(e.target.value)} /></div>
          </div>
          <Button size="sm" onClick={save}>Salvar zoneamento</Button>

          <div className="pt-3 border-t border-border">
            <p className="text-xs font-semibold mb-2">Zoneamentos do talhão ({fieldZones.length})</p>
            <ul className="divide-y divide-border">
              {fieldZones.map(z => (
                <li key={z.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-semibold">{z.name}</p>
                    <p className="text-muted-foreground">Base {z.basePopulation.toLocaleString('pt-BR')} sem/ha · {z.lowFactor}x / {z.midFactor}x / {z.highFactor}x · {z.driver}</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => { zonesRepo.remove(z.id); onChange(); }}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
              {fieldZones.length === 0 && <li className="text-xs text-muted-foreground py-3">Nenhum zoneamento salvo.</li>}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Prescrição estimada (VRT sementes)</CardTitle></CardHeader>
        <CardContent>
          {!prescription ? (
            <p className="text-xs text-muted-foreground py-6">Informe área do talhão para gerar a prescrição estimada (split 1/3 por zona).</p>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Zona BAIXA" pop={pop * Number(low)} area={prescription.lowArea} seeds={prescription.lowSeeds} color="bg-amber-500/10 text-amber-700" />
                <Stat label="Zona MÉDIA" pop={pop * Number(mid)} area={prescription.midArea} seeds={prescription.midSeeds} color="bg-primary/10 text-primary" />
                <Stat label="Zona ALTA" pop={pop * Number(high)} area={prescription.highArea} seeds={prescription.highSeeds} color="bg-green-600/10 text-green-700" />
              </div>
              <div className="text-xs space-y-1 border-t border-border pt-2">
                <p>Sementes total VRT: <strong>{prescription.total.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</strong></p>
                <p>Sementes total taxa fixa: {prescription.uniformTotal.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</p>
                <p>Diferença: <strong>{(prescription.total - prescription.uniformTotal).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</strong> ({((prescription.total / prescription.uniformTotal - 1) * 100).toFixed(1)}%)</p>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Estimativa preliminar assumindo 1/3 da área por classe de zona. Para prescrição definitiva, refine os polígonos por mapa de produtividade/NDVI e CTC.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, pop, area, seeds, color }: { label: string; pop: number; area: number; seeds: number; color: string }) {
  return (
    <div className={`rounded-md p-2 ${color}`}>
      <p className="text-[10px] font-semibold uppercase">{label}</p>
      <p className="text-xs mt-1">{pop.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} sem/ha</p>
      <p className="text-[10px] text-muted-foreground">{area.toFixed(1)} ha</p>
      <p className="text-[10px] text-muted-foreground">≈ {seeds.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} sementes</p>
    </div>
  );
}
