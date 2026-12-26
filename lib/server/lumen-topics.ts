export interface MasteredTopic {
  titulo: string;
  asignatura: string;
  nivel: string;
  /** Códigos oficiales del currículo, por ejemplo M.4.1.1 */
  codigos: string[];
}

const CODE = /\b(?:M|LL|CN|CS)\.(?:[A-Z]{1,2}\.)?\d+(?:\.\d+)+/g;

/**
 * El perfil guarda los títulos que aprobó, y lo escribe el navegador del alumno: solo cuenta lo que
 * existe en el plan de estudios, con los códigos oficiales de allí.
 */
export function topicsFromSyllabus(syllabus: unknown, mastered: unknown): MasteredTopic[] {
  if (!Array.isArray(mastered)) return [];
  const titles = new Set(mastered.filter((t) => typeof t === 'string'));
  const topics: MasteredTopic[] = [];
  for (const [asignatura, levels] of Object.entries(syllabus as Record<string, object>)) {
    for (const [nivel, units] of Object.entries(levels)) {
      for (const unit of Object.values(units as Record<string, unknown>)) {
        const temas = (unit as { temas?: unknown } | null)?.temas;
        if (!Array.isArray(temas)) continue;
        for (const t of temas) {
          const titulo = typeof t === 'string' ? t : t.titulo;
          if (!titles.has(titulo)) continue;
          const destrezas = typeof t === 'string' ? [] : (t.destrezas ?? []);
          topics.push({
            titulo,
            asignatura,
            nivel,
            codigos: [...new Set<string>(destrezas.join(' ').match(CODE) ?? [])],
          });
        }
      }
    }
  }
  return topics;
}
