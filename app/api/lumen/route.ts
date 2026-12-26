import { apiError, apiSuccess } from '@/lib/server/api-response';
import { signInWithLumenPass } from '@/lib/server/lumen-pass';
import { createLogger } from '@/lib/logger';

const log = createLogger('LumenPass');

/** Sin sesión previa: el código de un solo uso que entregó Lumen es la prueba. */
export async function POST(req: Request) {
  if (!(Number(req.headers.get('content-length')) <= 500)) {
    return apiError('INVALID_REQUEST', 413, 'Request too large');
  }
  const body = await req.json().catch(() => null);
  try {
    const token = await signInWithLumenPass(body?.code);
    if (!token) return apiError('UNAUTHORIZED', 401, 'Invalid or expired pass');
    const res = apiSuccess({ token });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (error) {
    log.error('Lumen sign-in failed', error);
    return apiError('UPSTREAM_ERROR', 502, 'Lumen sign-in is not available');
  }
}
