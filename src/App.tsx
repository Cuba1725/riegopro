import { useCallback, useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { requestPersistentStorage } from './db/database';
import { createServiceDraft } from './db/servicesRepo';
import { useBackButton } from './hooks/useBackButton';
import { ClientsPage } from './pages/ClientsPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { ServiceDetailPage } from './pages/ServiceDetailPage';
import { ServiceEditorPage } from './pages/ServiceEditorPage';
import { initializeNativeChrome } from './services/platform';
import type { AppRoute, Client, Property, ServiceRecord } from './types/domain';

export function App() {
  const [route, setRoute] = useState<AppRoute>({ view: 'home' });
  const [previousView, setPreviousView] = useState<'home' | 'clients' | 'history'>('home');

  useEffect(() => {
    void requestPersistentStorage();
    void initializeNativeChrome();
  }, []);

  const navigateTab = useCallback((view: 'home' | 'clients' | 'history') => {
    setPreviousView(view);
    setRoute({ view });
    window.scrollTo({ top: 0 });
  }, []);

  const handleNewService = useCallback(async (client?: Client, property?: Property) => {
    const draft = await createServiceDraft({ client, property });
    setRoute({ view: 'service-edit', serviceId: draft.id, initialTab: 'datos' });
    window.scrollTo({ top: 0 });
  }, []);

  const handleOpenService = useCallback(
    (service: ServiceRecord) => {
      if (route.view === 'home' || route.view === 'clients' || route.view === 'history') {
        setPreviousView(route.view);
      }
      if (service.status === 'finalizado') {
        setRoute({ view: 'service-detail', serviceId: service.id });
      } else {
        setRoute({ view: 'service-edit', serviceId: service.id, initialTab: 'checklist' });
      }
      window.scrollTo({ top: 0 });
    },
    [route.view]
  );

  const handleBack = useCallback((): boolean => {
    if (route.view === 'service-edit') {
      window.dispatchEvent(new Event('riegopro:request-editor-exit'));
      return true;
    }
    if (route.view === 'service-detail') {
      setRoute({ view: previousView });
      return true;
    }
    if (route.view !== 'home') {
      setRoute({ view: 'home' });
      return true;
    }
    return false;
  }, [previousView, route.view]);

  useBackButton(handleBack);

  const showBottomNav =
    route.view === 'home' ||
    route.view === 'clients' ||
    route.view === 'history' ||
    route.view === 'service-detail';

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#262626]">
      {route.view === 'home' && (
        <HomePage
          onNewService={() => void handleNewService()}
          onOpenClients={() => navigateTab('clients')}
          onOpenHistory={() => navigateTab('history')}
          onOpenService={handleOpenService}
        />
      )}

      {route.view === 'clients' && (
        <ClientsPage
          onStartServiceForClient={(client, property) => void handleNewService(client, property)}
        />
      )}

      {route.view === 'history' && <HistoryPage onOpenService={handleOpenService} />}

      {route.view === 'service-edit' && (
        <ServiceEditorPage
          serviceId={route.serviceId}
          initialTab={route.initialTab}
          onBack={() => navigateTab(previousView)}
          onFinalized={(id) => {
            setRoute({ view: 'service-detail', serviceId: id });
            window.scrollTo({ top: 0 });
          }}
          onDeleted={() => navigateTab(previousView)}
        />
      )}

      {route.view === 'service-detail' && (
        <ServiceDetailPage
          serviceId={route.serviceId}
          onBack={() => navigateTab(previousView)}
          onEditDraft={(id) => {
            setRoute({ view: 'service-edit', serviceId: id, initialTab: 'datos' });
            window.scrollTo({ top: 0 });
          }}
          onDeleted={() => navigateTab('history')}
        />
      )}

      {showBottomNav && (
        <BottomNav
          currentView={route.view}
          onNavigate={navigateTab}
          onNewService={() => void handleNewService()}
        />
      )}
    </div>
  );
}

export default App;
