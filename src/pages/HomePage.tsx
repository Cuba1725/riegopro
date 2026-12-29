import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ChevronRight,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  ContactRound,
  FileEdit,
  Loader2,
  PlusCircle,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ChecklistStatusSummary } from '../components/ChecklistStatusSummary';
import {
  WORK_TYPE_LABELS,
  computeChecklistSummary,
  formatDisplayDate,
  todayIsoDate,
} from '../constants/checklist';
import { db } from '../db/database';
import { getTechnicianDisplayName } from '../db/technicianProfileRepo';
import type { CloudAccountController, CloudSyncStatus } from '../hooks/useCloudAccount';
import type { ServiceRecord } from '../types/domain';

interface HomePageProps {
  onNewService: () => void;
  onOpenClients: () => void;
  onOpenHistory: () => void;
  onOpenTechnicianProfile: () => void;
  onOpenService: (service: ServiceRecord) => void;
  cloudAccount?: CloudAccountController;
}

function cloudChipLabel(user: boolean, status: CloudSyncStatus): string {
  if (!user) return 'Solo local';
  if (status === 'connecting' || status === 'syncing') return 'Sincronizando…';
  if (status === 'synced') return 'Sincronizado';
  if (status === 'offline') return 'Sin conexión';
  if (status === 'error') return 'Revisar sync';
  return 'Cuenta Google';
}

export function HomePage({
  onNewService,
  onOpenClients,
  onOpenHistory,
  onOpenTechnicianProfile,
  onOpenService,
  cloudAccount,
}: HomePageProps) {
  const services = useLiveQuery(async () => {
    const all = await db.services.toArray();
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, []);

  const clientsCount = useLiveQuery(() => db.clients.count(), []) ?? 0;
  const technicianName = useLiveQuery(() => getTechnicianDisplayName(), []) ?? '';

  const list = services ?? [];
  const drafts = list.filter((s) => s.status === 'borrador');
  const finalized = list.filter((s) => s.status === 'finalizado');
  const latestDraft = drafts[0] ?? null;
  const latestDraftSummary = latestDraft
    ? computeChecklistSummary(latestDraft.checklist, latestDraft.sectors)
    : null;
  const recentServices = list.slice(0, 5);
  const today = todayIsoDate();
  const upcomingVisits = list
    .filter((service) => service.nextMaintenanceDate && service.nextMaintenanceDate >= today)
    .sort((a, b) => (a.nextMaintenanceDate ?? '').localeCompare(b.nextMaintenanceDate ?? ''))
    .slice(0, 3);

  const currentMonth = new Date().toISOString().slice(0, 7);
  const servicesThisMonth = list.filter((s) => s.date.startsWith(currentMonth)).length;
  const cloudUser = cloudAccount?.user ?? null;
  const cloudStatus = cloudAccount?.status ?? 'signed-out';
  const cloudBusy = cloudStatus === 'connecting' || cloudStatus === 'syncing';

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-24">
      {/* Encabezado principal */}
      <header
        className="border-b border-[#DADADA] bg-[#F4F4F4] px-4 pb-4"
        style={{ paddingTop: 'calc(1rem + var(--rp-safe-top))' }}
      >
        <div className="flex items-center justify-between gap-3">
          <BrandLogo onDark={false} />
          {cloudAccount && (
            <button
              type="button"
              onClick={onOpenTechnicianProfile}
              aria-label="Estado de cuenta y sincronización"
              className="flex min-h-9 items-center gap-1.5 rounded-full border border-[#DADADA] bg-[#F4F4F4] px-2.5 py-1 text-[11px] font-semibold text-neutral-600 active:bg-[#E8E8E8]"
            >
              {cloudBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B25E00]" />
              ) : !cloudUser ? (
                <CloudOff className="h-3.5 w-3.5 text-neutral-400" />
              ) : cloudStatus === 'error' ? (
                <AlertCircle className="h-3.5 w-3.5 text-red-600" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-[#B25E00]" />
              )}
              <span>{cloudChipLabel(Boolean(cloudUser), cloudStatus)}</span>
            </button>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-neutral-600">
          {technicianName ? (
            <p className="truncate">
              Técnico: <strong className="font-semibold text-[#262626]">{technicianName}</strong>
            </p>
          ) : (
            <span />
          )}
          <span className="shrink-0 tabular-nums">{finalized.length} finalizados</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-4">
        {/* Acción principal */}
        <button
          type="button"
          onClick={onNewService}
          className="flex min-h-[68px] w-full items-center justify-between rounded-2xl bg-[#FF8C00] px-4 py-3 text-[#262626] active:bg-[#E07B00]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <PlusCircle className="h-7 w-7 shrink-0" strokeWidth={2.4} />
            <div className="min-w-0 text-left">
              <p className="font-display text-xl font-semibold leading-tight">
                Nuevo documento
              </p>
              <p className="mt-0.5 truncate text-xs font-medium text-[#262626]/80">
                Mantenimiento o presupuesto de trabajo
              </p>
            </div>
          </div>
          <ChevronRight className="h-6 w-6 shrink-0" strokeWidth={2.5} />
        </button>

        {/* Banner de recuperación de borrador */}
        {latestDraft && (
          <button
            type="button"
            onClick={() => onOpenService(latestDraft)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#DADADA] border-l-4 border-l-[#FF8C00] bg-[#F4F4F4] p-3.5 text-left active:bg-[#EAEAEA]"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B25E00]">
                <FileEdit className="h-3.5 w-3.5" />
                Continuar borrador activo
              </p>
              <p className="truncate font-display text-lg font-semibold text-[#262626]">
                {latestDraft.clientName || 'Sin cliente asignado'}
              </p>
              <p className="text-xs tabular-nums text-neutral-600">
                {latestDraft.code} · {latestDraftSummary?.reviewed}/{latestDraftSummary?.total} ítems
                revisados · {latestDraftSummary?.percentReviewed}%
              </p>
              {latestDraftSummary && (
                <ChecklistStatusSummary compact counts={latestDraftSummary} />
              )}
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#B25E00]" />
          </button>
        )}

        {upcomingVisits.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[#262626]">
              Próximas visitas
            </h2>
            <div className="space-y-2">
              {upcomingVisits.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => onOpenService(service)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3 text-left active:bg-[#EAEAEA]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#262626]">
                      {service.clientName || 'Sin cliente asignado'}
                    </p>
                    <p className="truncate text-xs text-neutral-600">
                      {service.address || service.locality || service.code}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[#FFF1DF] px-2 py-1 text-xs font-semibold tabular-nums text-[#8A4B00]">
                    {formatDisplayDate(service.nextMaintenanceDate!)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Resumen numérico */}
        <section className="grid grid-cols-3 gap-2.5" aria-label="Resumen operativo">
          <div className="rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3">
            <p className="font-display text-3xl font-semibold leading-none tabular-nums text-[#262626]">
              {servicesThisMonth}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-neutral-600">
              Este mes
            </p>
          </div>

          <div className="rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3">
            <p className="font-display text-3xl font-semibold leading-none tabular-nums text-[#262626]">
              {drafts.length}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-neutral-600">
              Borradores
            </p>
          </div>

          <div className="rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3">
            <p className="font-display text-3xl font-semibold leading-none tabular-nums text-[#262626]">
              {clientsCount}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-neutral-600">
              Clientes
            </p>
          </div>
        </section>

        {/* Accesos directos */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenClients}
            className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3 text-left active:bg-[#EAEAEA]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1DF] text-[#B25E00]">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0 text-left">
              <p className="font-display text-lg font-semibold leading-tight text-[#262626]">
                Clientes
              </p>
              <p className="truncate text-[11px] text-neutral-600">Agenda y predios</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3 text-left active:bg-[#EAEAEA]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1DF] text-[#B25E00]">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div className="min-w-0 text-left">
              <p className="font-display text-lg font-semibold leading-tight text-[#262626]">
                Historial
              </p>
              <p className="truncate text-[11px] text-neutral-600">Trabajos y PDF</p>
            </div>
          </button>
        </section>

        <button
          type="button"
          onClick={onOpenTechnicianProfile}
          className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3 text-left active:bg-[#EAEAEA]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAEAEA] text-[#262626]">
            <ContactRound className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-semibold text-[#262626]">Perfil del técnico</p>
            <p className="text-[11px] text-neutral-600">Datos profesionales, cuenta y respaldo</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400" />
        </button>

        {/* Servicios recientes */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-[#262626]">
              <Clock className="h-5 w-5 text-[#B25E00]" />
              Servicios recientes
            </h2>
            {list.length > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-semibold text-[#262626] underline decoration-[#FF8C00] decoration-2 underline-offset-2"
              >
                Ver todos
              </button>
            )}
          </div>

          {recentServices.length === 0 ? (
            <div className="space-y-2 rounded-2xl border border-dashed border-[#CFCFCF] bg-[#F4F4F4] p-6 text-center">
              <p className="font-display text-lg font-semibold text-[#262626]">
                Sin servicios registrados
              </p>
              <p className="text-sm leading-relaxed text-neutral-600">
                Todo lo que registres se guarda automáticamente en este teléfono y funciona sin
                conexión a internet.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentServices.map((service) => {
                const summary = computeChecklistSummary(service.checklist, service.sectors);
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => onOpenService(service)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] p-3.5 text-left active:bg-[#EAEAEA]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold tabular-nums text-neutral-500">
                          {service.code}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            service.status === 'finalizado'
                              ? 'bg-[#FFF1DF] text-[#8A4B00]'
                              : 'bg-[#E8E8E8] text-[#262626]'
                          }`}
                        >
                          {service.status === 'finalizado' ? 'Finalizado' : 'Borrador'}
                        </span>
                      </div>
                      <p className="truncate text-[15px] font-semibold text-[#262626]">
                        {service.clientName || 'Sin cliente asignado'}
                      </p>
                      <p className="truncate text-xs tabular-nums text-neutral-600">
                        {WORK_TYPE_LABELS[service.workType]} · {formatDisplayDate(service.date)} ·{' '}
                        {summary.reviewed}/{summary.total} ítems
                      </p>
                      <ChecklistStatusSummary compact counts={summary} />
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
