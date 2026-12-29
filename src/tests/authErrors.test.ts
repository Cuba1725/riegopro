import { describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app', () => ({
  getApps: () => [],
  getApp: () => ({}),
  initializeApp: () => ({}),
}));
vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: { credential: vi.fn() },
  getAuth: () => ({}),
  onAuthStateChanged: vi.fn(),
  signInWithCredential: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({ getFirestore: () => ({}) }));
vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: {
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  },
}));

import { describeAuthError } from '../services/firebase';

function authError(code: string, message = ''): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

describe('mensajes de error de autenticación', () => {
  it('explica cuando Google Sign-In no está habilitado', () => {
    expect(describeAuthError(authError('auth/configuration-not-found'))).toMatch(/no está habilitado/i);
    expect(describeAuthError(authError('auth/operation-not-allowed'))).toMatch(/no está habilitado/i);
  });

  it('indica dominio no autorizado y ventana emergente bloqueada', () => {
    expect(describeAuthError(authError('auth/unauthorized-domain'))).toMatch(/dominio/i);
    expect(describeAuthError(authError('auth/popup-blocked'))).toMatch(/ventanas emergentes/i);
  });

  it('trata cancelaciones y falta de conexión con mensajes claros', () => {
    expect(describeAuthError(authError('auth/popup-closed-by-user'))).toBe('Inicio de sesión cancelado.');
    expect(describeAuthError(authError('auth/network-request-failed'))).toMatch(/Sin conexión/i);
    expect(describeAuthError(authError('auth/internal-error', 'network request failed'))).toMatch(/Sin conexión/i);
  });

  it('identifica problemas de configuración nativa de Android', () => {
    expect(describeAuthError(authError('auth/internal-error', 'GOOGLE_PROVIDER_NOT_ENABLED'))).toMatch(
      /google-services\.json/i
    );
    expect(describeAuthError(authError('auth/internal-error', 'default_web_client_id missing'))).toMatch(
      /Android/i
    );
  });

  it('explica el error 16 de Credential Manager por SHA-1 no registrado', () => {
    const message = describeAuthError(new Error('[16] Account reauth failed'));
    expect(message).toMatch(/código 16/i);
    expect(message).toMatch(/SHA-1/i);
    expect(message).toMatch(/release/i);
  });

  it('incluye el detalle para errores desconocidos', () => {
    expect(describeAuthError(new Error('fallo raro'))).toContain('fallo raro');
    expect(describeAuthError(null)).toBe('No se pudo iniciar sesión con Google.');
  });
});
