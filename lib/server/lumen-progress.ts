import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import '@/lib/server/auth'; // Inicializa Firebase Admin
import syllabus from '@/lib/data/syllabus.json';
import { topicsFromSyllabus } from '@/lib/server/lumen-topics';
import type { MasteredTopic } from '@/lib/server/lumen-topics';

/**
 * Lo que NEWMAN Lumen puede leer de un alumno: los temas que ya dominó. Solo lectura.
 * Quién pregunta se comprueba en lumen-caller.ts.
 */
const STUDENT_EMAIL = /^[^@\s]+@newman\.education$/;

/** Los temas que dominó, o null si no tiene cuenta de alumno en CORDIS. */
export async function progressOf(email: unknown): Promise<{ temas: MasteredTopic[] } | null> {
  if (typeof email !== 'string' || email.length > 200 || !STUDENT_EMAIL.test(email)) return null;
  const user = await getAuth()
    .getUserByEmail(email)
    .catch((error) => {
      if (error?.code !== 'auth/user-not-found') throw error;
      return null;
    });
  if (!user || user.disabled || !user.emailVerified) return null;
  const db = getFirestore();
  const [account, profile] = await Promise.all([
    db.doc(`users/${user.uid}`).get(),
    db.doc(`users/${user.uid}/data/profile`).get(),
  ]);
  const role = account.data()?.role;
  if (role && role !== 'student') return null;
  return { temas: topicsFromSyllabus(syllabus, profile.data()?.masteredTopics) };
}
