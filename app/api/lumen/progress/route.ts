import { apiError } from '@/lib/server/api-response';
import { isLumen } from '@/lib/server/lumen-caller';
import { progressOf } from '@/lib/server/lumen-progress';
import { createLogger } from '@/lib/logger';

const log = createLogger('LumenProgress');

/** Lo llama el servidor de NEWMAN Lumen. El correo va en el cuerpo para que no quede en los registros. */
export async function POST(req: Request) {
  try {
    if (!(await isLumen(req.headers.get('authorization')))) {
      return apiError('UNAUTHORIZED', 401, 'Unauthorized request');
    }
    if (!(Number(req.headers.get('content-length')) <= 500)) {
      return apiError('INVALID_REQUEST', 413, 'Request too large');
    }
    const body = await req.json().catch(() => null);
    const progress = await progressOf(body?.correo);
    return Response.json(progress ?? { temas: null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    log.error('Progress lookup failed', error);
    return apiError('UPSTREAM_ERROR', 502, 'Progress is not available');
  }
}
