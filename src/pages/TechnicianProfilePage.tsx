import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Plus, Save, Trash2, Upload, UserRound } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import {
  createEmptyTechnicianProfile,
  getTechnicianProfile,
  saveTechnicianProfile,
} from '../db/technicianProfileRepo';
import { exportBackup, importBackupFile } from '../services/backup';
import type { TechnicianProfile } from '../types/domain';

interface TechnicianProfilePageProps {
  onBack: () => void;
}

const inputClassName =
  'w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm text-[#262626] placeholder:text-neutral-400 focus:border-[#FF8C00] focus:bg-white focus:outline-none disabled:opacity-60';

export function TechnicianProfilePage({ onBack }: TechnicianProfilePageProps) {
  const [profile, setProfile] = useState<TechnicianProfile>(createEmptyTechnicianProfile);
  const [savedProfile, setSavedProfile] = useState<TechnicianProfile>(createEmptyTechnicianProfile);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const hasUnsavedChanges = !loading && JSON.stringify(profile) !== JSON.stringify(savedProfile);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await getTechnicianProfile();
      setProfile(loaded);
      setSavedProfile(loaded);
    } catch {
      setLoadError('No se pudo cargar el perfil guardado. Comprueba el almacenamiento local y vuelve a intentar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const requestExit = () => {
      if (!hasUnsavedChanges || window.confirm('Tienes cambios sin guardar. ¿Quieres salir sin guardarlos?')) {
        onBack();
      }
    };
    window.addEventListener('riegopro:request-technician-profile-exit', requestExit);
    return () => window.removeEventListener('riegopro:request-technician-profile-exit', requestExit);
  }, [hasUnsavedChanges, onBack]);

  const updateField = <K extends keyof TechnicianProfile>(field: K, value: TechnicianProfile[K]) => {
    setProfile((current) => ({ ...current, [field]: value }));
    setSaveSucceeded(false);
    setSaveError(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveSucceeded(false);
    setSaveError(null);
    try {
      const saved = await saveTechnicianProfile(profile);
      setProfile(saved);
      setSavedProfile(saved);
      setSaveSucceeded(true);
    } catch (error) {
      setSaveError(error instanceof Error ? `No se pudo guardar el perfil: ${error.message}` : 'No se pudo guardar el perfil. Vuelve a intentar.');
    } finally {
      setSaving(false);
    }
  };

  const updateNetwork = (index: number, field: 'name' | 'value', value: string) => {
    updateField(
      'otherSocialNetworks',
      profile.otherSocialNetworks.map((network, networkIndex) =>
        networkIndex === index ? { ...network, [field]: value } : network
      )
    );
  };

  const addNetwork = () => {
    updateField('otherSocialNetworks', [...profile.otherSocialNetworks, { name: '', value: '' }]);
  };

  const removeNetwork = (index: number) => {
    updateField('otherSocialNetworks', profile.otherSocialNetworks.filter((_, i) => i !== index));
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    setBackupError(null);
    try {
      const result = await exportBackup();
      setBackupMessage(result.message);
    } catch (error) {
      setBackupError(error instanceof Error ? `No se pudo exportar el respaldo: ${error.message}` : 'No se pudo exportar el respaldo.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreFile = async (file: File) => {
    setBackupMessage(null);
    setBackupError(null);
    const confirmed = window.confirm(
      'Restaurar este respaldo reemplazará TODOS los datos actuales del dispositivo (clientes, servicios, fotos y configuración). ¿Quieres continuar?'
    );
    if (!confirmed) return;
    setBackupBusy(true);
    try {
      const summary = await importBackupFile(file);
      const reloaded = await getTechnicianProfile();
      setProfile(reloaded);
      setSavedProfile(reloaded);
      setBackupMessage(
        `Respaldo restaurado: ${summary.clients} clientes, ${summary.services} servicios y ${summary.photos} fotos.`
      );
    } catch (error) {
      setBackupError(error instanceof Error ? `No se pudo restaurar el respaldo: ${error.message}` : 'No se pudo restaurar el respaldo.');
    } finally {
      setBackupBusy(false);
    }
  };

  const requestBack = () => {
    if (!hasUnsavedChanges || window.confirm('Tienes cambios sin guardar. ¿Quieres salir sin guardarlos?')) {
      onBack();
    }
  };

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: { type?: string; placeholder?: string; autoComplete?: string } = {}
  ) => (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-neutral-600">{label}</span>
      <input
        type={options.type ?? 'text'}
        value={value}
        placeholder={options.placeholder}
        autoComplete={options.autoComplete}
        disabled={loading || saving || Boolean(loadError)}
        onChange={(event) => onChange(event.target.value)}
        className={inputClassName}
      />
    </label>
  );

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-8">
      <header
        className="bg-[#262626] text-white px-4 py-3 border-b-4 border-[#FF8C00]"
        style={{ paddingTop: 'calc(0.75rem + var(--rp-safe-top))' }}
      >
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={requestBack}
            aria-label="Volver"
            className="flex min-h-11 min-w-11 items-center justify-center rounded border border-neutral-600 text-neutral-200 active:bg-neutral-700"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <BrandLogo compact />
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-300">Perfil profesional</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-4">
        <section className="rounded-md border border-neutral-300 border-t-4 border-t-[#FF8C00] bg-white p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#262626] text-[#FF8C00]">
              <UserRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold uppercase tracking-wide text-[#262626]">Datos del técnico</h1>
              <p className="mt-1 text-sm leading-relaxed text-neutral-600">Se guardan en este dispositivo y estarán disponibles sin conexión.</p>
            </div>
          </div>
        </section>

        {loadError && (
          <div role="alert" className="space-y-3 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            <p>{loadError}</p>
            <button type="button" onClick={() => void loadProfile()} className="min-h-10 rounded border border-red-400 px-3 font-bold active:bg-red-100">
              Volver a cargar
            </button>
          </div>
        )}

        {loading ? (
          <div role="status" className="rounded-md border border-neutral-300 bg-white p-5 text-center text-sm text-neutral-600">Cargando perfil…</div>
        ) : (
          <>
            <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-4">
              <h2 className="font-display text-lg font-bold uppercase text-[#262626]">Información principal</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {field('Nombre', profile.firstName, (value) => updateField('firstName', value), { autoComplete: 'given-name' })}
                {field('Apellido', profile.lastName, (value) => updateField('lastName', value), { autoComplete: 'family-name' })}
                <div className="sm:col-span-2">
                  {field('Especialidad o descripción profesional', profile.specialty, (value) => updateField('specialty', value), { placeholder: 'Ej.: Instalación y mantenimiento de riego' })}
                </div>
              </div>
            </section>

            <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-4">
              <h2 className="font-display text-lg font-bold uppercase text-[#262626]">Contacto</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {field('Teléfono', profile.phone, (value) => updateField('phone', value), { type: 'tel', autoComplete: 'tel' })}
                {field('WhatsApp', profile.whatsapp, (value) => updateField('whatsapp', value), { type: 'tel', autoComplete: 'tel' })}
              </div>
            </section>

            <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-4">
              <h2 className="font-display text-lg font-bold uppercase text-[#262626]">Presencia digital</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {field('Instagram', profile.instagram, (value) => updateField('instagram', value), { placeholder: '@usuario o URL' })}
                {field('Correo electrónico', profile.email, (value) => updateField('email', value), { type: 'email', autoComplete: 'email' })}
                <div className="sm:col-span-2">
                  {field('Sitio web', profile.website, (value) => updateField('website', value), { type: 'url', placeholder: 'https://' })}
                </div>
              </div>

              <div className="space-y-2 border-t border-neutral-200 pt-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-600">Otras redes sociales</h3>
                  <button
                    type="button"
                    onClick={addNetwork}
                    disabled={saving || Boolean(loadError)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded border border-[#262626] px-3 text-xs font-bold uppercase text-[#262626] active:bg-neutral-100 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" /> Agregar
                  </button>
                </div>
                {profile.otherSocialNetworks.length === 0 ? (
                  <p className="text-xs text-neutral-500">Puedes agregar redes adicionales si las usas profesionalmente.</p>
                ) : (
                  <div className="space-y-2.5">
                    {profile.otherSocialNetworks.map((network, index) => (
                      <div key={index} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_2.75rem] items-end gap-2 rounded border border-neutral-200 bg-[#F9F9F9] p-2">
                        <label className="min-w-0">
                          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Red</span>
                          <input
                            type="text"
                            value={network.name}
                            placeholder="LinkedIn"
                            disabled={saving || Boolean(loadError)}
                            onChange={(event) => updateNetwork(index, 'name', event.target.value)}
                            className={inputClassName}
                          />
                        </label>
                        <label className="min-w-0">
                          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Usuario o URL</span>
                          <input
                            type="text"
                            value={network.value}
                            placeholder="Usuario o enlace"
                            disabled={saving || Boolean(loadError)}
                            onChange={(event) => updateNetwork(index, 'value', event.target.value)}
                            className={inputClassName}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => removeNetwork(index)}
                          disabled={saving || Boolean(loadError)}
                          aria-label={`Eliminar red social ${index + 1}`}
                          className="flex min-h-11 items-center justify-center rounded border border-neutral-300 bg-white text-neutral-600 active:bg-red-50 active:text-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-4">
              <div>
                <h2 className="font-display text-lg font-bold uppercase text-[#262626]">Datos y respaldo</h2>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                  Guarda una copia completa de clientes, servicios, fotos y perfil para recuperarla si cambiás de teléfono o reinstalás la app.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleExportBackup()}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-neutral-300 bg-[#F4F4F4] px-3 text-xs font-bold uppercase tracking-wide text-[#262626] active:bg-neutral-200 disabled:opacity-50"
                >
                  <Download className="h-4 w-4 text-[#FF8C00]" />
                  {backupBusy ? 'Procesando…' : 'Exportar respaldo'}
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => restoreInputRef.current?.click()}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-neutral-300 bg-[#F4F4F4] px-3 text-xs font-bold uppercase tracking-wide text-[#262626] active:bg-neutral-200 disabled:opacity-50"
                >
                  <Upload className="h-4 w-4 text-[#FF8C00]" />
                  Restaurar respaldo
                </button>
              </div>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                aria-label="Archivo de respaldo"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void handleRestoreFile(file);
                }}
              />
              {backupMessage && <p role="status" className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{backupMessage}</p>}
              {backupError && <p role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{backupError}</p>}
            </section>

            <div className="space-y-2 pb-2">
              {saveSucceeded && <p role="status" className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">Perfil guardado en este dispositivo.</p>}
              {saveError && <p role="alert" className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{saveError}</p>}
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || loading || Boolean(loadError)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md border-2 border-[#262626] bg-[#FF8C00] px-4 font-bold uppercase tracking-wide text-[#262626] active:bg-[#E07B00] disabled:opacity-60"
              >
                <Save className="h-5 w-5" /> {saving ? 'Guardando…' : 'Guardar perfil'}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
