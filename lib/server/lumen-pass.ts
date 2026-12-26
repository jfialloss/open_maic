import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import '@/lib/server/auth'; // Inicializa Firebase Admin

/**
 * Ingreso desde NEWMAN Lumen: el alumno llega con un código de un solo uso y este servidor lo
 * canjea con Lumen. Solo abre cuentas de alumno; tutores y administradores entran con Google.
 */
const LUMEN_URL = process.env.LUMEN_URL || 'https://lumen.newman.education';
const STUDENT_EMAIL = /^[^@\s]+@newman\.education$/;

async function redeem(code: string): Promise<{ correo: string; nombre: string } | null> {
  const res = await fetch(`${LUMEN_URL}/pase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ codigo: code, destino: 'cordis' }),
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Lumen answered ${res.status}`);
  return res.json();
}

/** Devuelve un token de Firebase para el alumno, o null si el pase no sirve o la cuenta no es de alumno. */
export async function signInWithLumenPass(code: unknown): Promise<string | null> {
  if (typeof code !== 'string' || !/^[\w-]{43}$/.test(code)) return null;
  const person = await redeem(code);
  const email = person?.correo?.toLowerCase() ?? '';
  if (!STUDENT_EMAIL.test(email) || email === process.env.NEXT_PUBLIC_ADMIN_EMAIL?.toLowerCase()) return null;

  const auth = getAuth();
  const user = await auth.getUserByEmail(email).catch((error) => {
    if (error?.code !== 'auth/user-not-found') throw error;
    return auth.createUser({ email, emailVerified: true, displayName: person!.nombre });
  });
  // Una cuenta sin correo confirmado pudo crearla otra persona: no se le entrega al alumno
  if (user.disabled || !user.emailVerified) return null;
  const role = (await getFirestore().doc(`users/${user.uid}`).get()).data()?.role;
  if (role && role !== 'student') return null;
  return auth.createCustomToken(user.uid);
}
