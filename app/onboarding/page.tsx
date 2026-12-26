'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/lib/hooks/use-auth';
import { createLogger } from '@/lib/logger';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { takeReturn } from '@/lib/utils/return-to';
import { GraduationCap, Loader2, Check } from 'lucide-react';

const log = createLogger('Onboarding');

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [isSaving, setIsSaving] = useState(false);

  // If unauthenticated entirely, bounce to login
  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const handleCreateProfile = async () => {
    try {
      setIsSaving(true);
      const userRef = doc(db, 'users', user.uid);
      const existing = (await getDoc(userRef)).data();
      // El alta siempre es de alumno; solo un administrador asigna el rol de tutor.
      await setDoc(userRef, {
        role: 'student',
        email: user.email,
        displayName: user.displayName,
        grade: existing?.grade || '5º Grado de EGB', // Grado predeterminado para sincronización temprana
        createdAt: existing?.createdAt || serverTimestamp()
      }, { merge: true });
      toast.success('¡Perfil configurado con éxito!');
      router.push(takeReturn());
    } catch (error) {
      log.error('Failed to create profile', error);
      toast.error('Ocurrió un error al configurar tu perfil.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-gradient-to-b from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 flex flex-col items-center justify-center p-4 overflow-x-hidden relative">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="z-10 w-full max-w-[500px]"
      >
        <div className="w-full rounded-2xl border border-border/60 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-xl shadow-black/[0.03] p-8 text-center flex flex-col items-center">
          
          <motion.h1
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2"
          >
            Configura tu Perfil
          </motion.h1>
          
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-sm text-muted-foreground/80 mb-8"
          >
            Tu cuenta se creará como alumno. Si eres docente, pide a un administrador que te asigne el rol de tutor.
          </motion.p>

          <div className="flex justify-center w-full mb-8">
            <RoleCard
              icon={GraduationCap}
              title="Alumno"
              description="Aprende y participa"
            />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="w-full"
          >
            <Button
              onClick={handleCreateProfile}
              disabled={isSaving}
              className="w-full h-12 bg-sky-600 hover:bg-sky-700 text-white transition-all shadow-sm group font-medium"
            >
              {isSaving ? (
                <Loader2 className="size-4 animate-spin mr-2" />
              ) : null}
              {isSaving ? 'Guardando...' : 'Comenzar Aventura'}
            </Button>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}

function RoleCard({
  icon: Icon,
  title,
  description,
}: {
  icon: any;
  title: string;
  description: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="relative flex flex-col items-center p-6 rounded-xl border-2 border-sky-500 bg-sky-50 dark:bg-sky-500/10 shadow-sm"
    >
      <div className="absolute top-3 right-3 text-sky-500">
        <Check className="size-4 stroke-[3]" />
      </div>
      <div className="p-3 rounded-full mb-4 bg-sky-100 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400">
        <Icon className="size-6" />
      </div>
      <h3 className="font-semibold mb-1 text-sky-700 dark:text-sky-400">{title}</h3>
      <p className="text-[11px] text-muted-foreground max-w-[120px] text-center leading-tight">
        {description}
      </p>
    </motion.div>
  );
}
