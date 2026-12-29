import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronRight,
  ClipboardList,
  Clock,
  ContactRound,
  FileEdit,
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
import type { ServiceRecord } from '../types/domain';

interface HomePageProps {
  onNewService: () => void;
  onOpenClients: () => void;
  onOpenHistory: () => void;
  onOpenTechnicianProfile: () => void;
  onOpenService: (service: ServiceRecord) => void;
}

export function HomePage({
  onNewService,
  onOpenClients,
  onOpenHistory,
  onOpenTechnicianProfile,
  onOpenService,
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

  return (
    <div className="min-h-screen pb-24">
      {/* Encabezado principal */}
      <header
        className="bg-[#262626] text-white px-4 pb-5 border-b-4 border-[#FF8C00]"
        style={{ paddingTop: 'calc(1rem + var(--rp-safe-top))' }}
      >
        <div className="flex items-center justify-between gap-3">
          <BrandLogo />
          <span className="text-xs text-neutral-300 tabular-nums">
            {finalized.length} finalizados
          </span>
        </div>

        {technicianName && (
          <p className="mt-3 text-xs text-neutral-300">
            Técnico: <strong className="text-white">{technicianName}</strong>
          </p>
        )}
      </header>

      <main className="px-4 py-4 space-y-4 max-w-2xl mx-auto">
        {/* Acción principal */}
        <button
          type="button"
          onClick={onNewService}
          className="w-full min-h-[68px] rounded-md bg-[#FF8C00] text-[#262626] border-2 border-[#262626] px-4 py-3 flex items-center justify-between shadow-sm active:bg-[#E07B00]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <PlusCircle className="w-7 h-7 shrink-0" strokeWidth={2.4} />
            <div className="text-left min-w-0">
              <p className="font-display font-bold text-xl uppercase leading-tight tracking-wide">
                Nuevo documento
              </p>
              <p className="text-xs font-medium text-[#262626]/90 mt-0.5 truncate">
                Mantenimiento o presupuesto de trabajo
              </p>
            </div>
          </div>
          <ChevronRight className="w-6 h-6 shrink-0" strokeWidth={2.5} />
        </button>

        {/* Banner de recuperación de borrador */}
        {latestDraft && (
          <button
            type="button"
            onClick={() => onOpenService(latestDraft)}
            className="w-full text-left bg-[#262626] text-white border-l-4 border-[#FF8C00] rounded-md p-3.5 flex items-center justify-between gap-3 active:bg-[#323232]"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF8C00] flex items-center gap-1.5">
                <FileEdit className="w-3.5 h-3.5" />
                Continuar borrador activo
              </p>
              <p className="font-display font-bold text-lg uppercase truncate">
                {latestDraft.clientName || 'Sin cliente asignado'}
              </p>
              <p className="text-xs text-neutral-300 tabular-nums">
                {latestDraft.code} · {latestDraftSummary?.reviewed}/{latestDraftSummary?.total} ítems
                revisados · {latestDraftSummary?.percentReviewed}%
              </p>
              {latestDraftSummary && (
                <ChecklistStatusSummary compact counts={latestDraftSummary} />
              )}
            </div>
            <ChevronRight className="w-5 h-5 text-[#FF8C00] shrink-0" />
          </button>
        )}

        {upcomingVisits.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display font-bold text-xl uppercase tracking-wide text-[#262626]">
              Próximas visitas
            </h2>
            <div className="space-y-2">
              {upcomingVisits.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => onOpenService(service)}
                  className="flex w-full items-center justify-between gap-3 rounded-md border border-neutral-300 bg-white p-3 text-left active:bg-neutral-50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-sm text-[#262626]">
                      {service.clientName || 'Sin cliente asignado'}
                    </p>
                    <p className="truncate text-xs text-neutral-600">
                      {service.address || service.locality || service.code}
                    </p>
                  </div>
                  <span className="shrink-0 rounded bg-[#FFF1DF] px-2 py-1 text-xs font-bold tabular-nums text-[#8A4B00]">
                    {formatDisplayDate(service.nextMaintenanceDate!)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Resumen numérico */}
        <section className="grid grid-cols-3 gap-2.5" aria-label="Resumen operativo">
          <div className="bg-white border border-neutral-300 rounded-md p-3 border-t-4 border-t-[#FF8C00]">
            <p className="font-display font-bold text-3xl leading-none tabular-nums text-[#262626]">
              {servicesThisMonth}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-1.5">
              Este mes
            </p>
          </div>

          <div className="bg-white border border-neutral-300 rounded-md p-3 border-t-4 border-t-[#262626]">
            <p className="font-display font-bold text-3xl leading-none tabular-nums text-[#262626]">
              {drafts.length}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-1.5">
              Borradores
            </p>
          </div>

          <div className="bg-white border border-neutral-300 rounded-md p-3 border-t-4 border-t-neutral-500">
            <p className="font-display font-bold text-3xl leading-none tabular-nums text-[#262626]">
              {clientsCount}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-1.5">
              Clientes
            </p>
          </div>
        </section>

        {/* Accesos directos */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenClients}
            className="min-h-[68px] bg-white border border-neutral-300 rounded-md p-3 flex items-center gap-3 active:bg-neutral-100"
          >
            <div className="w-10 h-10 rounded bg-[#262626] text-[#FF8C00] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="text-left min-w-0">
              <p className="font-display font-bold text-lg uppercase leading-tight text-[#262626]">
                Clientes
              </p>
              <p className="text-[11px] text-neutral-600 truncate">Agenda y predios</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="min-h-[68px] bg-white border border-neutral-300 rounded-md p-3 flex items-center gap-3 active:bg-neutral-100"
          >
            <div className="w-10 h-10 rounded bg-[#262626] text-[#FF8C00] flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="text-left min-w-0">
              <p className="font-display font-bold text-lg uppercase leading-tight text-[#262626]">
                Historial
              </p>
              <p className="text-[11px] text-neutral-600 truncate">Trabajos y PDF</p>
            </div>
          </button>
        </section>

        <button
          type="button"
          onClick={onOpenTechnicianProfile}
          className="flex min-h-[60px] w-full items-center gap-3 rounded-md border border-neutral-300 bg-white p-3 text-left active:bg-neutral-100"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#262626] text-[#FF8C00]">
            <ContactRound className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-bold uppercase text-[#262626]">Perfil del técnico</p>
            <p className="text-[11px] text-neutral-600">Datos profesionales y de contacto</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400" />
        </button>

        {/* Servicios recientes */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-xl uppercase tracking-wide text-[#262626] flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#FF8C00]" />
              Servicios recientes
            </h2>
            {list.length > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-bold uppercase tracking-wide text-[#262626] underline decoration-[#FF8C00] decoration-2 underline-offset-2"
              >
                Ver todos
              </button>
            )}
          </div>

          {recentServices.length === 0 ? (
            <div className="bg-white border border-dashed border-neutral-300 rounded-md p-6 text-center space-y-2">
              <p className="font-display font-bold text-lg uppercase text-[#262626]">
                Sin servicios registrados
              </p>
              <p className="text-sm text-neutral-600 leading-relaxed">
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
                    className="w-full text-left bg-white border border-neutral-300 rounded-md p-3.5 flex items-center justify-between gap-3 active:bg-neutral-100"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-neutral-500 tabular-nums">
                          {service.code}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                            service.status === 'finalizado'
                              ? 'bg-[#FF8C00] text-[#262626]'
                              : 'bg-[#262626] text-white'
                          }`}
                        >
                          {service.status === 'finalizado' ? 'Finalizado' : 'Borrador'}
                        </span>
                      </div>
                      <p className="font-bold text-[15px] text-[#262626] truncate">
                        {service.clientName || 'Sin cliente asignado'}
                      </p>
                      <p className="text-xs text-neutral-600 truncate tabular-nums">
                        {WORK_TYPE_LABELS[service.workType]} · {formatDisplayDate(service.date)} ·{' '}
                        {summary.reviewed}/{summary.total} ítems
                      </p>
                      <ChecklistStatusSummary compact counts={summary} />
                    </div>
                    <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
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
