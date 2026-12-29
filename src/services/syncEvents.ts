export const DATA_CHANGED_EVENT = 'riegopro:data-changed';
export const PROFILE_UPDATED_EVENT = 'riegopro:profile-updated';

export function notifyLocalDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
  }
}

export function notifyProfileUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT));
  }
}
