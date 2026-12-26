'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { findSimilarGlobalClassroom } from '@/lib/utils/cloud-sync';

/**
 * Enlace desde otras aplicaciones: /curso?materia=ciencias&tema=...
 * Abre el curso de ese tema si ya existe en la biblioteca. Si no, deja el tema listo para crearlo.
 */
function FindCourse() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, role } = useAuth();
  const subject = params.get('materia') ?? '';
  const topic = params.get('tema') ?? '';
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user || !role || failed) return;
    if (!subject || !topic) {
      router.replace('/');
      return;
    }
    let current = true;
    findSimilarGlobalClassroom(subject, '', topic)
      .then((found) => {
        if (!current) return;
        const ready = found?.stage?.id && (found.status ?? 'completed') === 'completed';
        router.replace(
          ready
            ? `/classroom/${found.stage!.id}`
            : `/?${new URLSearchParams({ materia: subject, tema: topic })}`,
        );
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [user, role, subject, topic, failed, router]);

  return (
    <main className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 p-6 text-center">
      {failed ? (
        <>
          <p role="alert">No pudimos buscar el curso. Revisa tu internet.</p>
          <button
            onClick={() => setFailed(false)}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
          >
            Intentar de nuevo
          </button>
        </>
      ) : (
        <p role="status" className="text-muted-foreground">
          Buscando tu curso…
        </p>
      )}
    </main>
  );
}

export default function CoursePage() {
  return (
    <Suspense>
      <FindCourse />
    </Suspense>
  );
}
