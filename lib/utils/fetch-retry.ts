/**
 * fetch con reintentos ante respuestas transitorias (cuota/servidor ocupado).
 *
 * Pensado para llamadas idempotentes como /api/generate/tts: el body debe ser
 * reutilizable (string), y se respeta el AbortSignal de `init`.
 */

const DEFAULT_RETRY_STATUSES = [429, 500, 502, 503, 504];

export interface FetchRetryOptions {
  /** Esperas entre intentos en ms; su longitud es el número de reintentos. */
  delaysMs?: number[];
  retryStatuses?: number[];
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function fetchWithRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  { delaysMs = [2000, 5000], retryStatuses = DEFAULT_RETRY_STATUSES }: FetchRetryOptions = {},
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let response: Response | undefined;
    try {
      response = await fetch(input, init);
    } catch (err) {
      // Errores de red se reintentan; una cancelación no.
      if ((err as Error)?.name === 'AbortError' || attempt >= delaysMs.length) throw err;
    }
    if (response && (!retryStatuses.includes(response.status) || attempt >= delaysMs.length)) {
      return response;
    }
    await sleep(delaysMs[attempt] + Math.floor(Math.random() * 500), init.signal);
  }
}
