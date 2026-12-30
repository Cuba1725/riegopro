import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { LegacyAdoptionDialog } from './components/LegacyAdoptionDialog';
import { NewDocumentModeDialog } from './components/NewDocumentModeDialog';
import { requestPersistentStorage } from './db/database';
import { createServiceDraft } from './db/servicesRepo';
import { useBackButton } from './hooks/useBackButton';
import { useCloudAccount } from './hooks/useCloudAccount';
import { ClientsPage } from './pages/ClientsPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { ServiceDetailPage } from './pages/ServiceDetailPage';
import { ServiceEditorPage } from './pages/ServiceEditorPage';
import { TechnicianProfilePage } from './pages/TechnicianProfilePage';
import { initializeNativeChrome } from './services/platform';
import { resolveDocumentMode } from './services/documentCompatibility';
import type { AppRoute, Client, DocumentMode, Property, ServiceRecord } from './types/domain';

export function App() {
  const cloudAccount = useCloudAccount();
  const [route, setRoute] = useState<AppRoute>({ view: 'home' });
  const [previousView, setPreviousView] = useState<'home' | 'clients' | 'history'>('home');
  const [newDocumentTarget, setNewDocumentTarget] = useState<{ client?: Client; property?: Property } | null>(null);
  const [creatingDocument, setCreatingDocument] = useState(false);
  const [createDocumentError, setCreateDocumentError] = useState<string | null>(null);

  const previousScopeKeyRef = useRef<string | null>(cloudAccount.activeScopeKey);

  useEffect(() => {
    void requestPersistentStorage();
    void initializeNativeChrome();
  }, []);

  // Al cambiar de ámbito (inicio/cierre/cambio de cuenta) se desmontan todas
  // las consultas anteriores y se vuelve a un punto de partida seguro.
  useEffect(() => {
    if (previousScopeKeyRef.current === cloudAccount.activeScopeKey) return;
    previousScopeKeyRef.current = cloudAccount.activeScopeKey;
    setRoute({ view: 'home' });
    setPreviousView('home');
    setNewDocumentTarget(null);
    setCreateDocumentError(null);
  }, [cloudAccount.activeScopeKey]);

  const navigateTab = useCallback((view: 'home' | 'clients' | 'history') => {
    setPreviousView(view);
    setRoute({ view });
    window.scrollTo({ top: 0 });
  }, []);

  const handleNewService = useCallback((client?: Client, property?: Property) => {
    setNewDocumentTarget({ client, property });
    setCreateDocumentError(null);
  }, []);

  const handleChooseDocumentMode = useCallback(async (documentMode: DocumentMode) => {
    setCreatingDocument(true);
    setCreateDocumentError(null);
    try {
      const draft = await createServiceDraft({ ...newDocumentTarget, documentMode });
      setNewDocumentTarget(null);
      setRoute({
        view: 'service-edit',
        serviceId: draft.id,
        initialTab: documentMode === 'presupuesto' ? 'presupuesto' : 'datos',
      });
      window.scrollTo({ top: 0 });
    } catch (error) {
      setCreateDocumentError(error instanceof Error ? `No se pudo crear el borrador: ${error.message}` : 'No se pudo crear el borrador. Vuelve a intentar.');
    } finally {
      setCreatingDocument(false);
    }
  }, [newDocumentTarget]);

  const handleOpenService = useCallback(
    (service: ServiceRecord) => {
      if (route.view === 'home' || route.view === 'clients' || route.view === 'history') {
        setPreviousView(route.view);
      }
      if (service.status === 'finalizado') {
        setRoute({ view: 'service-detail', serviceId: service.id });
      } else {
        setRoute({
          view: 'service-edit',
          serviceId: service.id,
          initialTab: resolveDocumentMode(service.documentMode) === 'presupuesto' ? 'presupuesto' : 'checklist',
        });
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
    if (route.view === 'technician-profile') {
      window.dispatchEvent(new Event('riegopro:request-technician-profile-exit'));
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

  // Ninguna página que consulte Dexie se monta hasta resolver el ámbito activo.
  if (cloudAccount.scopeStatus !== 'ready') {
    return (
      <div className="min-h-screen bg-[#F4F4F4] text-[#262626]">
        <main className="flex min-h-screen flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="font-display text-xl font-semibold">
            {cloudAccount.scopeStatus === 'error' ? 'Almacenamiento no disponible' : 'Preparando tu espacio…'}
          </p>
          <p className="text-sm text-neutral-600">
            {cloudAccount.scopeStatus === 'error'
              ? cloudAccount.scopeError ?? 'No se pudo abrir el almacenamiento local de esta cuenta.'
              : 'Verificando la cuenta y los datos locales antes de mostrar la aplicación.'}
          </p>
        </main>
        {cloudAccount.adoptionPrompt && (
          <LegacyAdoptionDialog
            prompt={cloudAccount.adoptionPrompt}
            error={cloudAccount.scopeError}
            onAdopt={cloudAccount.adoptLegacyData}
            onStartClean={cloudAccount.startCleanScope}
          />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F4F4] text-[#262626]">
      {route.view === 'home' && (
        <HomePage
          onNewService={() => void handleNewService()}
          onOpenClients={() => navigateTab('clients')}
          onOpenHistory={() => navigateTab('history')}
          onOpenTechnicianProfile={() => setRoute({ view: 'technician-profile' })}
          onOpenService={handleOpenService}
          cloudAccount={cloudAccount}
        />
      )}

      {route.view === 'clients' && (
        <ClientsPage
          onStartServiceForClient={(client, property) => void handleNewService(client, property)}
        />
      )}

      {route.view === 'history' && <HistoryPage onOpenService={handleOpenService} />}

      {route.view === 'technician-profile' && (
        <TechnicianProfilePage
          cloudAccount={cloudAccount}
          onBack={() => {
            setRoute({ view: 'home' });
            window.scrollTo({ top: 0 });
          }}
        />
      )}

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
          onNewService={() => handleNewService()}
        />
      )}

      <NewDocumentModeDialog
        open={newDocumentTarget !== null}
        error={createDocumentError}
        busy={creatingDocument}
        onChoose={(mode) => void handleChooseDocumentMode(mode)}
        onCancel={() => {
          if (creatingDocument) return;
          setNewDocumentTarget(null);
          setCreateDocumentError(null);
        }}
      />
    </div>
  );
}

export default App;
