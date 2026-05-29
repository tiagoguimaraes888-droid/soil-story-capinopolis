import { useEffect, useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tractor, Map as MapIcon, Layers, Image as ImageIcon, BarChart3, Sprout, Trash2, Upload } from 'lucide-react';
import {
  farmsRepo, fieldsRepo, mapsRepo, zonesRepo,
  fileToDataUrl, LAYER_LABEL, type Farm, type Field, type MapImage,
  type MapLayerType, type ManagementZone,
} from '@/lib/zonasStorage';
import { loadSoilData, type SoilRecord } from '@/lib/parseXlsx';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

export function AgroZonasDashboard() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [maps, setMaps] = useState<MapImage[]>([]);
  const [zones, setZones] = useState<ManagementZone[]>([]);
  const [soil, setSoil] = useState<SoilRecord[]>([]);

  const refresh = () => {
    setFarms(farmsRepo.list());
    setFields(fieldsRepo.list());
    setMaps(mapsRepo.list());
    setZones(zonesRepo.list());
  };

  useEffect(() => {
    refresh();
    loadSoilData().then(setSoil);
  }, []);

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
            <CadastrosTab farms={farms} fields={fields} soil={soil} onChange={refresh} />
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

/* ---------- Tab: Cadastros ---------- */
function CadastrosTab({ farms, fields, onChange }: { farms: Farm[]; fields: Field[]; onChange: () => void }) {
  const [fName, setFName] = useState('');
  const [fCity, setFCity] = useState('');
  const [fState, setFState] = useState('');

  const [tFarm, setTFarm] = useState<string>('');
  const [tName, setTName] = useState('');
  const [tArea, setTArea] = useState('');
  const [tSoil, setTSoil] = useState<string>('');

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader><CardTitle className="text-sm">Nova fazenda</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2"><Label>Nome</Label><Input value={fName} onChange={e => setFName(e.target.value)} /></div>
            <div><Label>Cidade</Label><Input value={fCity} onChange={e => setFCity(e.target.value)} /></div>
            <div><Label>UF</Label><Input value={fState} onChange={e => setFState(e.target.value)} maxLength={2} /></div>
          </div>
          <Button
            size="sm"
            onClick={() => {
              if (!fName.trim()) return toast.error('Informe o nome da fazenda');
              farmsRepo.create({ name: fName.trim(), city: fCity.trim() || undefined, state: fState.trim().toUpperCase() || undefined });
              setFName(''); setFCity(''); setFState('');
              toast.success('Fazenda cadastrada');
              onChange();
            }}
          >Cadastrar fazenda</Button>

          <div className="pt-2">
            <p className="text-xs font-semibold mb-2">Cadastradas ({farms.length})</p>
            <ul className="divide-y divide-border max-h-64 overflow-auto">
              {farms.map(f => (
                <li key={f.id} className="flex items-center justify-between py-2 text-sm">
                  <span><strong>{f.name}</strong> <span className="text-muted-foreground">{f.city}{f.city && f.state ? ', ' : ''}{f.state}</span></span>
                  <Button variant="ghost" size="icon" onClick={() => { farmsRepo.remove(f.id); onChange(); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                </li>
              ))}
              {farms.length === 0 && <li className="text-xs text-muted-foreground py-3">Nenhuma fazenda.</li>}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Novo talhão</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Fazenda</Label>
            <Select value={tFarm} onValueChange={setTFarm}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>{farms.map(f => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2"><Label>Nome do talhão</Label><Input value={tName} onChange={e => setTName(e.target.value)} /></div>
            <div><Label>Área (ha)</Label><Input type="number" value={tArea} onChange={e => setTArea(e.target.value)} /></div>
            <div>
              <Label>Tipo de solo</Label>
              <Select value={tSoil} onValueChange={setTSoil}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {['Argiloso', 'Arenoso', 'Siltoso', 'Franco', 'Franco-argiloso', 'Franco-arenoso'].map(s =>
                    <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => {
              if (!tFarm) return toast.error('Selecione a fazenda');
              if (!tName.trim()) return toast.error('Informe o nome do talhão');
              fieldsRepo.create({ farmId: tFarm, name: tName.trim(), areaHa: tArea ? Number(tArea) : undefined, soilType: tSoil || undefined });
              setTName(''); setTArea(''); setTSoil('');
              toast.success('Talhão cadastrado');
              onChange();
            }}
          >Cadastrar talhão</Button>

          <div className="pt-2">
            <p className="text-xs font-semibold mb-2">Cadastrados ({fields.length})</p>
            <ul className="divide-y divide-border max-h-64 overflow-auto">
              {fields.map(f => {
                const farm = farms.find(x => x.id === f.farmId);
                return (
                  <li key={f.id} className="flex items-center justify-between py-2 text-sm">
                    <span><strong>{f.name}</strong> <span className="text-muted-foreground">· {farm?.name ?? '—'} {f.areaHa ? `· ${f.areaHa} ha` : ''} {f.soilType ? `· ${f.soilType}` : ''}</span></span>
                    <Button variant="ghost" size="icon" onClick={() => { fieldsRepo.remove(f.id); onChange(); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </li>
                );
              })}
              {fields.length === 0 && <li className="text-xs text-muted-foreground py-3">Nenhum talhão.</li>}
            </ul>
          </div>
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

  const fieldOptions = useMemo(() => fields.map(f => {
    const farm = farms.find(x => x.id === f.farmId);
    return { id: f.id, label: `${farm?.name ?? '—'} / ${f.name}` };
  }), [fields, farms]);

  async function handleImport() {
    if (!fieldId) return toast.error('Selecione o talhão');
    if (files.length === 0) return toast.error('Selecione 1 ou mais arquivos de imagem');
    const field = fields.find(f => f.id === fieldId)!;
    for (const file of files) {
      if (!file.type.startsWith('image/')) { toast.error(`Arquivo "${file.name}" não é imagem.`); continue; }
      const dataUrl = await fileToDataUrl(file);
      mapsRepo.create({
        fieldId,
        farmId: field.farmId,
        layerType,
        name: name.trim() || file.name.replace(/\.[^.]+$/, ''),
        year: year ? Number(year) : undefined,
        source: source.trim() || undefined,
        dataUrl,
      });
    }
    toast.success(`${files.length} mapa(s) importado(s)`);
    setFiles([]); setName('');
    onChange();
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
          <Button size="sm" onClick={handleImport}>Importar mapas</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Mapas importados ({maps.length})</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 max-h-[520px] overflow-auto">
            {maps.map(m => {
              const field = fields.find(f => f.id === m.fieldId);
              const farm = farms.find(f => f.id === m.farmId);
              return (
                <div key={m.id} className="border border-border rounded-md overflow-hidden bg-card">
                  <img src={m.dataUrl} alt={m.name} className="w-full h-32 object-cover" />
                  <div className="p-2 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold truncate">{m.name}</p>
                      <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { mapsRepo.remove(m.id); onChange(); }}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant="secondary" className="text-[10px]">{LAYER_LABEL[m.layerType]}</Badge>
                      {m.year && <Badge variant="outline" className="text-[10px]">{m.year}</Badge>}
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">{farm?.name} / {field?.name}</p>
                  </div>
                </div>
              );
            })}
            {maps.length === 0 && <p className="col-span-2 text-xs text-muted-foreground py-6 text-center">Nenhum mapa importado ainda.</p>}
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
                    <img src={m.dataUrl} alt={m.name} className="w-full h-56 object-contain bg-muted" />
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
