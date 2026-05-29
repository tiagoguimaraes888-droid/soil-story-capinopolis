import { useState } from 'react';
import { Dashboard } from '@/components/Dashboard';
import { SamplingDashboard } from '@/components/SamplingDashboard';
import { AgroZonasDashboard } from '@/components/AgroZonasDashboard';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Leaf, ClipboardList, Sprout } from 'lucide-react';
import tesaLogo from '@/assets/tesa-logo.png';

type ModuleKey = 'fertilidade' | 'amostragem' | 'zonas';

const Index = () => {
  const [activeModule, setActiveModule] = useState<ModuleKey>('fertilidade');

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b border-border bg-card/80 backdrop-blur-md">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center gap-4">
            <div className="flex items-center gap-3">
              <img src={tesaLogo} alt="TESA Agricultura de Precisão" className="h-12 w-auto object-contain" />
              <h1 className="text-lg font-bold leading-tight sr-only">
                TESA <span className="block text-xs font-normal text-muted-foreground">Agricultura de Precisão</span>
              </h1>
            </div>

            <nav className="ml-6 flex gap-1">
              <button
                onClick={() => setActiveModule('fertilidade')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeModule === 'fertilidade'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                <Leaf className="h-4 w-4" />
                Fertilidade do Solo
              </button>
              <button
                onClick={() => setActiveModule('amostragem')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeModule === 'amostragem'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                Controle de Amostragem
              </button>
              <button
                onClick={() => setActiveModule('zonas')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeModule === 'zonas'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                <Sprout className="h-4 w-4" />
                Zonas de Manejo
              </button>
            </nav>

            <div className="ml-auto">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      {activeModule === 'fertilidade' && <Dashboard />}
      {activeModule === 'amostragem' && (
        <main className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8 py-6">
          <SamplingDashboard />
        </main>
      )}
      {activeModule === 'zonas' && <AgroZonasDashboard />}
    </div>
  );
};

export default Index;
