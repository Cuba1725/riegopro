import { getActiveDb } from './scope';
import type { TechnicianProfile, TechnicianSocialNetwork } from '../types/domain';
import { DEFAULT_TECHNICIAN } from '../constants/checklist';
import { notifyLocalDataChanged, notifyProfileUpdated } from '../services/syncEvents';

export const TECHNICIAN_PROFILE_SETTING_KEY = 'technician_profile';
export const TECHNICIAN_PROFILE_UPDATED_AT_KEY = 'technician_profile_updated_at';

/** Nombre visible del técnico; usa el perfil configurado o el valor histórico por defecto. */
export function resolveTechnicianDisplayName(profile: TechnicianProfile): string {
  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
  return fullName || DEFAULT_TECHNICIAN;
}

/** Lee el nombre visible del perfil guardado sin lanzar si el almacenamiento falla. */
export async function getTechnicianDisplayName(): Promise<string> {
  try {
    const db = getActiveDb();
    const setting = await db.settings.get(TECHNICIAN_PROFILE_SETTING_KEY);
    return resolveTechnicianDisplayName(parseTechnicianProfileSetting(setting?.value));
  } catch {
    return DEFAULT_TECHNICIAN;
  }
}

export function createEmptyTechnicianProfile(): TechnicianProfile {
  return {
    firstName: '',
    lastName: '',
    phone: '',
    whatsapp: '',
    instagram: '',
    otherSocialNetworks: [],
    email: '',
    website: '',
    specialty: '',
  };
}

/** Valida la forma almacenada; propiedades desconocidas se ignoran al normalizar. */
export function isTechnicianProfile(value: unknown): value is TechnicianProfile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const textFields = [
    'firstName', 'lastName', 'phone', 'whatsapp', 'instagram', 'email', 'website', 'specialty',
  ];
  return textFields.every((field) => typeof candidate[field] === 'string') &&
    Array.isArray(candidate.otherSocialNetworks) &&
    candidate.otherSocialNetworks.every((network: unknown) => {
      if (typeof network !== 'object' || network === null || Array.isArray(network)) return false;
      const item = network as Record<string, unknown>;
      return typeof item.name === 'string' && typeof item.value === 'string';
    });
}

function normalizeProfile(profile: TechnicianProfile): TechnicianProfile {
  const text = (value: string) => value.trim();
  return {
    firstName: text(profile.firstName),
    lastName: text(profile.lastName),
    phone: text(profile.phone),
    whatsapp: text(profile.whatsapp),
    instagram: text(profile.instagram),
    otherSocialNetworks: profile.otherSocialNetworks
      .map((network: TechnicianSocialNetwork) => ({ name: text(network.name), value: text(network.value) }))
      .filter((network) => network.name || network.value),
    email: text(profile.email),
    website: text(profile.website),
    specialty: text(profile.specialty),
  };
}

/** Devuelve un perfil vacío si aún no fue configurado o su contenido no es válido. */
export async function getTechnicianProfile(): Promise<TechnicianProfile> {
  const db = getActiveDb();
  const setting = await db.settings.get(TECHNICIAN_PROFILE_SETTING_KEY);
  if (!setting) return createEmptyTechnicianProfile();

  try {
    const parsed: unknown = JSON.parse(setting.value);
    return isTechnicianProfile(parsed)
      ? normalizeProfile(parsed)
      : createEmptyTechnicianProfile();
  } catch {
    return createEmptyTechnicianProfile();
  }
}

/** Guarda una versión normalizada del perfil bajo una clave estable de settings. */
export async function saveTechnicianProfile(
  profile: TechnicianProfile
): Promise<TechnicianProfile> {
  if (!isTechnicianProfile(profile)) {
    throw new Error('El perfil del técnico tiene un formato inválido.');
  }
  const db = getActiveDb();
  const normalized = normalizeProfile(profile);
  const updatedAt = new Date().toISOString();
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({
      key: TECHNICIAN_PROFILE_SETTING_KEY,
      value: JSON.stringify(normalized),
    });
    await db.settings.put({
      key: TECHNICIAN_PROFILE_UPDATED_AT_KEY,
      value: updatedAt,
    });
  });
  notifyLocalDataChanged();
  return normalized;
}

/** Fecha de la última modificación local del perfil (para resolver sincronización). */
export async function getTechnicianProfileUpdatedAt(): Promise<string> {
  const db = getActiveDb();
  const setting = await db.settings.get(TECHNICIAN_PROFILE_UPDATED_AT_KEY);
  return setting?.value ?? '';
}

/**
 * Guarda un perfil recibido desde Google/Firestore sin marcarlo como cambio local
 * pendiente ni disparar una nueva sincronización.
 */
export async function saveTechnicianProfileFromCloud(
  profile: TechnicianProfile,
  updatedAt: string
): Promise<TechnicianProfile> {
  if (!isTechnicianProfile(profile)) {
    throw new Error('El perfil recibido tiene un formato inválido.');
  }
  const db = getActiveDb();
  const normalized = normalizeProfile(profile);
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({
      key: TECHNICIAN_PROFILE_SETTING_KEY,
      value: JSON.stringify(normalized),
    });
    await db.settings.put({
      key: TECHNICIAN_PROFILE_UPDATED_AT_KEY,
      value: updatedAt,
    });
  });
  notifyProfileUpdated();
  return normalized;
}

/** Indica si el perfil tiene algún dato cargado por el usuario. */
export function hasTechnicianProfileContent(profile: TechnicianProfile): boolean {
  return Boolean(
    profile.firstName.trim() ||
    profile.lastName.trim() ||
    profile.phone.trim() ||
    profile.whatsapp.trim() ||
    profile.instagram.trim() ||
    profile.email.trim() ||
    profile.website.trim() ||
    profile.specialty.trim() ||
    profile.otherSocialNetworks.some((network) => network.name.trim() || network.value.trim())
  );
}

/** Interpreta el setting dentro de una transacción que ya incluye settings. */
export function parseTechnicianProfileSetting(value: string | undefined): TechnicianProfile {
  if (value === undefined) return createEmptyTechnicianProfile();
  try {
    const parsed: unknown = JSON.parse(value);
    return isTechnicianProfile(parsed)
      ? normalizeProfile(parsed)
      : createEmptyTechnicianProfile();
  } catch {
    return createEmptyTechnicianProfile();
  }
}
