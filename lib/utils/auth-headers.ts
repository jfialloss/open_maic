import { auth } from '@/lib/firebase';

/** Cabecera con la sesión del usuario, para las rutas /api que la exigen */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
