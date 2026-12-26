'use client';

import { Stage } from '@/components/stage';
import { ThemeProvider } from '@/lib/hooks/use-theme';
import { toast } from 'sonner';
import { useStageStore } from '@/lib/store';
import { loadImageMapping } from '@/lib/utils/image-storage';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useSceneGenerator } from '@/lib/hooks/use-scene-generator';
import { useMediaGenerationStore } from '@/lib/store/media-generation';
import { useWhiteboardHistoryStore } from '@/lib/store/whiteboard-history';
import { createLogger } from '@/lib/logger';
import { MediaStageProvider } from '@/lib/contexts/media-stage-context';
import { generateMediaForOutlines } from '@/lib/media/media-orchestrator';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { processCloudDownload } from '@/lib/utils/cloud-sync';

const log = createLogger('Classroom');

export default function ClassroomDetailPage() {
  const params = useParams();
  const classroomId = params?.id as string;

  const { loadFromStorage } = useStageStore();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const generationStartedRef = useRef(false);

  const { generateRemaining, retrySingleOutline, stop } = useSceneGenerator({
    onComplete: () => {
      log.info('[Classroom] All scenes generated');
    },
  });

  const loadClassroom = useCallback(async () => {
    // El store puede conservar el curso anterior: solo cuenta el de esta dirección
    const loaded = () => useStageStore.getState().stage?.id === classroomId;
    try {
      await loadFromStorage(classroomId);

      // If IndexedDB had no data, try server-side storage (API-generated classrooms)
      if (!loaded()) {
        log.info('No IndexedDB data, trying server-side storage for:', classroomId);
        try {
          const res = await fetch(`/api/classroom?id=${encodeURIComponent(classroomId)}`);
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.classroom) {
              const { stage, scenes } = json.classroom;
              useStageStore.getState().setStage(stage);
              useStageStore.setState({
                scenes,
                currentSceneId: scenes[0]?.id ?? null,
              });
              log.info('Loaded from server-side storage:', classroomId);
            }
          }
        } catch (fetchErr) {
          log.warn('Server-side storage fetch failed:', fetchErr);
        }
      }

      // Abierto por enlace directo: se trae de la biblioteca global
      if (!loaded()) {
        await auth.authStateReady();
        if (!auth.currentUser) return; // useAuth lleva a iniciar sesión y después vuelve aquí
        const saved = await getDoc(doc(db, 'global_classrooms', classroomId));
        if (saved.exists() && saved.data().scenes?.length) {
          await processCloudDownload(classroomId, saved.data());
          await loadFromStorage(classroomId);
        }
        if (!loaded()) {
          setError(
            saved.exists()
              ? 'Este curso todavía se está creando. Vuelve en unos minutos.'
              : 'Este curso ya no está en la biblioteca.',
          );
          return;
        }
      }

      // Restore completed media generation tasks from IndexedDB
      await useMediaGenerationStore.getState().restoreFromDB(classroomId);
      // Restore generated agents for this stage
      const { loadGeneratedAgentsForStage } = await import('@/lib/orchestration/registry/store');
      const agentIds = await loadGeneratedAgentsForStage(classroomId);
      if (agentIds.length > 0) {
        const { useSettingsStore } = await import('@/lib/store/settings');
        useSettingsStore.getState().setSelectedAgentIds(agentIds);
      }
    } catch (error) {
      log.error('Failed to load classroom:', error);
      setError(error instanceof Error ? error.message : 'Failed to load classroom');
    } finally {
      setLoading(false);
    }
  }, [classroomId, loadFromStorage]);

  useEffect(() => {
    // Reset loading state on course switch to unmount Stage during transition,
    // preventing stale data from syncing back to the new course
    setLoading(true);
    setError(null);
    generationStartedRef.current = false;

    // Clear previous classroom's media tasks to prevent cross-classroom contamination.
    // Placeholder IDs (gen_img_1, gen_vid_1) are NOT globally unique across stages,
    // so stale tasks from a previous classroom would shadow the new one's.
    const mediaStore = useMediaGenerationStore.getState();
    mediaStore.revokeObjectUrls();
    useMediaGenerationStore.setState({ tasks: {} });

    // Clear whiteboard history to prevent snapshots from a previous course leaking in.
    useWhiteboardHistoryStore.getState().clearHistory();

    loadClassroom();

    // Cancel ongoing generation when classroomId changes or component unmounts
    return () => {
      stop();
    };
  }, [classroomId, loadClassroom, stop]);

  // Auto-resume generation for pending outlines
  useEffect(() => {
    if (loading || error || generationStartedRef.current) return;

    const state = useStageStore.getState();
    const { outlines, scenes, stage } = state;

    // Check if there are pending outlines
    const completedOrders = new Set(scenes.map((s) => s.order));
    const hasPending = outlines.some((o) => !completedOrders.has(o.order));

    if (hasPending && stage) {
      generationStartedRef.current = true;

      // Load generation params from sessionStorage (stored by generation-preview before navigating)
      const genParamsStr = sessionStorage.getItem('generationParams');
      const params = genParamsStr ? JSON.parse(genParamsStr) : {};

      // Reconstruct imageMapping from IndexedDB using pdfImages storageIds
      const storageIds = (params.pdfImages || [])
        .map((img: { storageId?: string }) => img.storageId)
        .filter(Boolean);

      loadImageMapping(storageIds).then((imageMapping) => {
        generateRemaining({
          pdfImages: params.pdfImages,
          imageMapping,
          stageInfo: {
            name: stage.name || '',
            description: stage.description,
            language: stage.language,
            style: stage.style,
          },
          agents: params.agents,
          userProfile: params.userProfile,
        });
      });
    } else if (outlines.length > 0 && stage) {
      // All scenes are generated, but some media may not have finished.
      // Resume media generation for any tasks not yet in IndexedDB.
      // generateMediaForOutlines skips already-completed tasks automatically.
      generationStartedRef.current = true;
      generateMediaForOutlines(outlines, stage.id).catch((err) => {
        log.warn('[Classroom] Media generation resume error:', err);
      });
    }
  }, [loading, error, generateRemaining]);

  // Hook auto-publicador hacia Firestore
  const [hasPublishedToCloud, setHasPublishedToCloud] = useState(false);
  
  useEffect(() => {
    if (hasPublishedToCloud) return;

    const checkAndPublish = () => {
      const state = useStageStore.getState();
      const mediaTasks = useMediaGenerationStore.getState().tasks;
      const { stage, scenes, generatingOutlines, failedOutlines } = state;
      
      // Si la máquina terminó todo
      const isExportable =
        scenes.length > 0 &&
        generatingOutlines.length === 0 &&
        failedOutlines.length === 0 &&
        (Object.keys(mediaTasks).length === 0 ||
         Object.values(mediaTasks).every((task) => task.status === 'done' || task.status === 'failed'));

      if (isExportable && stage && stage.subject && !stage.isPublishedToCloud) {
        import('@/lib/store/sync-store').then(({ useSyncStore }) => {
          if (useSyncStore.getState().isSyncing(classroomId)) return;

          log.info('Course fully generated and exportable, publishing to Global Cloud Library...');
          setHasPublishedToCloud(true);
          
          import('@/lib/utils/cloud-sync')
            .then(async ({ publishStageToCloud }) => {
              const user = auth.currentUser;
              if (user) {
                // Force flush any debounced state to IndexedDB before reading it for cloud upload
                await useStageStore.getState().saveToStorage();
                await publishStageToCloud(
                  classroomId, 
                  user.uid, 
                  user.displayName || 'Docente', 
                  stage.subject!
                );
              }
            })
            .catch(err => {
              log.error('Fallo al publicar auto a Cloud:', err);
            });
        });
      }
    };

    const unsubStage = useStageStore.subscribe(checkAndPublish);
    const unsubMedia = useMediaGenerationStore.subscribe(checkAndPublish);
    checkAndPublish();

    return () => {
      unsubStage();
      unsubMedia();
    };
  }, [classroomId, hasPublishedToCloud]);

  // Hook beforeunload to prevent accidental tab closing during generation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const state = useStageStore.getState();
      const mediaTasks = useMediaGenerationStore.getState().tasks;
      const { scenes, generatingOutlines, failedOutlines } = state;
      
      const isExportable =
        scenes.length > 0 &&
        generatingOutlines.length === 0 &&
        failedOutlines.length === 0 &&
        (Object.keys(mediaTasks).length === 0 ||
         Object.values(mediaTasks).every((task) => task.status === 'done' || task.status === 'failed'));

      if (!isExportable && state.stage) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  return (
    <ThemeProvider>
      <MediaStageProvider value={classroomId}>
        <div className="h-screen flex flex-col overflow-hidden">
          {loading ? (
            <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
              <div className="text-center text-muted-foreground">
                <p>Abriendo el curso…</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-900">
              <div className="text-center">
                <p className="text-destructive mb-4">{error}</p>
                <button
                  onClick={() => {
                    setError(null);
                    setLoading(true);
                    loadClassroom();
                  }}
                  className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
                >
                  Intentar de nuevo
                </button>
              </div>
            </div>
          ) : (
            <Stage onRetryOutline={retrySingleOutline} />
          )}
        </div>
      </MediaStageProvider>
    </ThemeProvider>
  );
}
