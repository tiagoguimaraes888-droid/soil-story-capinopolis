import { Droplets, Zap, Sprout, FlaskConical } from 'lucide-react';

interface StatCardsProps {
  stats: Record<string, any>;
}

export function StatCards({ stats }: StatCardsProps) {
  const cards = [
    { label: 'pH CaCl₂', value: stats.ph_media?.toFixed(2), icon: Droplets, color: 'text-primary' },
    { label: 'V (%)', value: stats.v_media?.toFixed(1), icon: Zap, color: 'text-accent' },
    { label: 'CTC pH 7,0', value: stats.ctc_media?.toFixed(1), icon: FlaskConical, color: 'text-agro-earth' },
    { label: 'P resina', value: stats.p_media?.toFixed(1), icon: Sprout, color: 'text-agro-leaf' },
    { label: 'K mg/dm³', value: stats.k_mg_media?.toFixed(1), icon: Zap, color: 'text-accent' },
    { label: 'Ca/Mg', value: stats.ca_mg_media?.toFixed(2), icon: FlaskConical, color: 'text-primary' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map(card => (
        <div key={card.label} className="card-agro p-4 flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <card.icon className={`h-3.5 w-3.5 ${card.color}`} />
            <span className="text-xs text-muted-foreground font-medium">{card.label}</span>
          </div>
          <span className="stat-value text-foreground">{card.value || '—'}</span>
        </div>
      ))}
    </div>
  );
}
