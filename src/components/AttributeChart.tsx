import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';

interface Attribute {
  key: string;
  label: string;
  unit: string;
  mediaKey: string;
  minKey: string;
  maxKey: string;
}

interface AttributeChartProps {
  attribute: Attribute;
  data: Record<string, any>[];
  years: string[];
}

function formatAno(ano: string): string {
  // Shorten year for display — also strips broken-encoding variants of "Verão"
  return String(ano || '')
    .replace(/Ver[ãa�\?o]{1,3}\s+/i, '')
    .replace(/Safrinha\s+/i, 'S')
    .trim();
}

export function AttributeChart({ attribute, data, years }: AttributeChartProps) {
  const chartData = data.map(d => ({
    ano: formatAno(d.ano),
    media: Number((d[`${attribute.key}_media`] || 0).toFixed(2)),
    min: Number((d[`${attribute.key}_min`] || 0).toFixed(2)),
    max: Number((d[`${attribute.key}_max`] || 0).toFixed(2)),
  }));

  // Calculate trend
  const values = chartData.map(d => d.media).filter(v => v > 0);
  const trend = values.length >= 2 
    ? ((values[values.length - 1] - values[0]) / values[0] * 100).toFixed(1)
    : null;

  return (
    <div className="card-agro p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="font-semibold text-sm">{attribute.label}</h3>
          {attribute.unit && <span className="text-xs text-muted-foreground">{attribute.unit}</span>}
        </div>
        {trend && (
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
            parseFloat(trend) > 0 
              ? 'bg-primary/10 text-primary' 
              : parseFloat(trend) < 0 
                ? 'bg-destructive/10 text-destructive' 
                : 'bg-muted text-muted-foreground'
          }`}>
            {parseFloat(trend) > 0 ? '+' : ''}{trend}%
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id={`grad-${attribute.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(142, 40%, 30%)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="hsl(142, 40%, 30%)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id={`grad-range-${attribute.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(38, 70%, 55%)" stopOpacity={0.15} />
              <stop offset="100%" stopColor="hsl(38, 70%, 55%)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(35, 15%, 88%)" />
          <XAxis 
            dataKey="ano" 
            tick={{ fontSize: 11, fill: 'hsl(30, 8%, 50%)' }} 
            axisLine={{ stroke: 'hsl(35, 15%, 88%)' }}
          />
          <YAxis 
            tick={{ fontSize: 11, fill: 'hsl(30, 8%, 50%)' }} 
            axisLine={{ stroke: 'hsl(35, 15%, 88%)' }}
          />
          <Tooltip 
            contentStyle={{ 
              backgroundColor: 'hsl(40, 25%, 99%)', 
              border: '1px solid hsl(35, 15%, 88%)',
              borderRadius: '8px',
              fontSize: '12px',
            }} 
          />
          <Legend wrapperStyle={{ fontSize: '11px' }} />
          <Area 
            type="monotone" 
            dataKey="max" 
            stroke="hsl(38, 70%, 55%)" 
            strokeWidth={1}
            strokeDasharray="4 2"
            fill={`url(#grad-range-${attribute.key})`}
            name="Máximo"
          />
          <Area 
            type="monotone" 
            dataKey="media" 
            stroke="hsl(142, 40%, 30%)" 
            strokeWidth={2.5}
            fill={`url(#grad-${attribute.key})`}
            name="Média"
          >
            <LabelList dataKey="media" position="top" fontSize={9} fill="hsl(142, 40%, 30%)" offset={8} />
          </Area>
          <Area 
            type="monotone" 
            dataKey="min" 
            stroke="hsl(20, 60%, 45%)" 
            strokeWidth={1}
            strokeDasharray="4 2"
            fill="none"
            name="Mínimo"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
