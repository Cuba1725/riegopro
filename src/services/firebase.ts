import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { isNativePlatform } from './platform';

export const firebaseConfig = {
  apiKey: 'AIzaSyA81fZIvKo2B6R87AEZw6X-QpCBN4UiRjk',
  authDomain: 'riegopro2027.firebaseapp.com',
  projectId: 'riegopro2027',
  storageBucket: 'riegopro2027.firebasestorage.app',
  messagingSenderId: '590956563031',
  appId: '1:590956563031:web:2a8ab682b2438bca0fb112',
};

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  phoneNumber: string | null;
}

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestore = getFirestore(firebaseApp);

function toCloudUser(user: User): CloudUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    phoneNumber: user.phoneNumber,
  };
}

export function subscribeToAuthState(
  listener: (user: CloudUser | null) => void
): () => void {
  return onAuthStateChanged(firebaseAuth, (user) => {
    listener(user ? toCloudUser(user) : null);
  });
}

function isPopupBlockedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string }).code ?? '';
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export async function signInWithGoogleAccount(): Promise<CloudUser | null> {
  if (isNativePlatform()) {
    const result = await FirebaseAuthentication.signInWithGoogle({
      skipNativeAuth: true,
    });
    const credential = result.credential;
    if (!credential?.idToken) {
      throw new Error('Google no devolvió un token de autenticación válido.');
    }
    const firebaseCredential = GoogleAuthProvider.credential(
      credential.idToken,
      credential.accessToken
    );
    const signedIn = await signInWithCredential(firebaseAuth, firebaseCredential);
    return signedIn.user ? toCloudUser(signedIn.user) : null;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(firebaseAuth, provider);
    return toCloudUser(result.user);
  } catch (error) {
    if (isPopupBlockedError(error)) {
      await signInWithRedirect(firebaseAuth, provider);
      return null;
    }
    throw error;
  }
}

export async function signOutAccount(): Promise<void> {
  if (isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Si el plugin nativo no estaba inicializado, igual cerramos la sesión web.
    }
  }
  await signOut(firebaseAuth);
}

export function describeAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? '';
  const message = error instanceof Error ? error.message : '';
  if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') {
    return 'Google Sign-In todavía no está habilitado en Firebase Console (Authentication > Sign-in method).';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Este dominio no está autorizado en Firebase Auth. Agrega el dominio en Authentication > Settings.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Inicio de sesión cancelado.';
  }
  if (code === 'auth/popup-blocked') {
    return 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta de nuevo.';
  }
  if (code === 'auth/network-request-failed' || /network|offline/i.test(message)) {
    return 'Sin conexión a internet. Conéctate para iniciar sesión con Google.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Ya existe una cuenta con ese correo usando otro método de inicio de sesión.';
  }
  if (/GOOGLE_PROVIDER_NOT_ENABLED|default_web_client_id/i.test(message)) {
    return 'Google Sign-In no está configurado para Android. Revisa google-services.json y el SHA-1 de la app.';
  }
  if (/\[16\]|account reauth failed/i.test(message)) {
    return 'Google rechazó la autenticación en Android (código 16). Verifica que el SHA-1 de la keystore de release esté registrado en Firebase y reinstala la app.';
  }
  if (/cancel/i.test(message)) {
    return 'Inicio de sesión cancelado.';
  }
  return `No se pudo iniciar sesión con Google${message ? `: ${message}` : '.'}`;
}

/** Fuerza la persistencia de la sesión en el almacenamiento local del navegador/WebView. */
export async function waitForAuthReady(): Promise<CloudUser | null> {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      unsubscribe();
      resolve(user ? toCloudUser(user) : null);
    });
  });
}
