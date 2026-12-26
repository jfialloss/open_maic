'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithCustomToken, signOut } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { auth } from '@/lib/firebase';

/** Llegada desde Lumen con #pase=…  Si algo falla, queda el ingreso con Google. */
export default function LumenPage() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = new URLSearchParams(window.location.hash.slice(1)).get('pase');
    // El código no se queda en la barra de direcciones ni en el historial
    window.history.replaceState(null, '', '/lumen');

    (async () => {
      try {
        // En un equipo compartido puede seguir abierta la cuenta de otro alumno
        await auth.authStateReady();
        if (auth.currentUser) await signOut(auth);
        if (!code) throw new Error('Missing pass');
        const res = await fetch('/api/lumen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) throw new Error(`Pass rejected: ${res.status}`);
        await signInWithCustomToken(auth, (await res.json()).token);
        router.replace('/');
      } catch {
        toast.error('No pudimos abrir tu cuenta desde Lumen. Entra con Google.');
        router.replace('/login');
      }
    })();
  }, [router]);

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
      <p className="text-sm">Abriendo tu cuenta…</p>
    </div>
  );
}
