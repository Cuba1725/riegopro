import { ClipboardList, Home, PlusCircle, Users } from 'lucide-react';
import type { AppRoute } from '../types/domain';

interface BottomNavProps {
  currentView: AppRoute['view'];
  onNavigate: (view: 'home' | 'clients' | 'history') => void;
  onNewService: () => void;
}

export function BottomNav({ currentView, onNavigate, onNewService }: BottomNavProps) {
  const isHome = currentView === 'home';
  const isClients = currentView === 'clients';
  const isHistory = currentView === 'history' || currentView === 'service-detail';

  const itemClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-1 flex-1 min-h-[60px] text-[11px] font-medium tracking-wide transition-colors ${
      active
        ? 'text-[#FF8C00]'
        : 'text-neutral-300 active:text-white'
    }`;

  return (
    <nav
      aria-label="Navegación principal"
      className="no-print fixed bottom-0 inset-x-0 z-30 bg-[#262626] border-t-2 border-[#FF8C00] flex items-stretch"
      style={{ paddingBottom: 'var(--rp-safe-bottom)' }}
    >
      <button type="button" className={itemClass(isHome)} onClick={() => onNavigate('home')}>
        <Home className="w-5 h-5" strokeWidth={isHome ? 2.6 : 2} />
        <span>Inicio</span>
      </button>

      <button
        type="button"
        className="flex flex-col items-center justify-center gap-1 flex-1 min-h-[60px] text-[11px] font-bold tracking-wide text-[#262626] bg-[#FF8C00] active:bg-[#E07B00]"
        onClick={onNewService}
      >
        <PlusCircle className="w-5 h-5" strokeWidth={2.5} />
        <span>Nuevo</span>
      </button>

      <button type="button" className={itemClass(isClients)} onClick={() => onNavigate('clients')}>
        <Users className="w-5 h-5" strokeWidth={isClients ? 2.6 : 2} />
        <span>Clientes</span>
      </button>

      <button type="button" className={itemClass(isHistory)} onClick={() => onNavigate('history')}>
        <ClipboardList className="w-5 h-5" strokeWidth={isHistory ? 2.6 : 2} />
        <span>Historial</span>
      </button>
    </nav>
  );
}
