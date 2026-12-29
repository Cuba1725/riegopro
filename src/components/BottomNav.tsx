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
    `relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
      active
        ? 'text-[#262626]'
        : 'text-neutral-500 active:text-[#262626]'
    }`;

  const indicator = <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#FF8C00]" aria-hidden="true" />;

  return (
    <nav
      aria-label="Navegación principal"
      className="no-print fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-[#DADADA] bg-[#F4F4F4]"
      style={{ paddingBottom: 'var(--rp-safe-bottom)' }}
    >
      <button type="button" className={itemClass(isHome)} onClick={() => onNavigate('home')}>
        {isHome && indicator}
        <Home className="h-5 w-5" strokeWidth={isHome ? 2.6 : 2} />
        <span>Inicio</span>
      </button>

      <button
        type="button"
        className="flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[#262626] active:bg-[#E07B00] bg-[#FF8C00]"
        onClick={onNewService}
      >
        <PlusCircle className="h-5 w-5" strokeWidth={2.5} />
        <span>Nuevo</span>
      </button>

      <button type="button" className={itemClass(isClients)} onClick={() => onNavigate('clients')}>
        {isClients && indicator}
        <Users className="h-5 w-5" strokeWidth={isClients ? 2.6 : 2} />
        <span>Clientes</span>
      </button>

      <button type="button" className={itemClass(isHistory)} onClick={() => onNavigate('history')}>
        {isHistory && indicator}
        <ClipboardList className="h-5 w-5" strokeWidth={isHistory ? 2.6 : 2} />
        <span>Historial</span>
      </button>
    </nav>
  );
}
