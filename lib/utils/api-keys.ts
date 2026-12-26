// Datos de cada proveedor que solo valen en este navegador: su clave y lo que el servidor le informó
const LOCAL_FIELDS = ['apiKey', 'isServerConfigured', 'serverBaseUrl', 'serverModels'];

/**
 * Copia un valor cambiando cada campo `apiKey` por el que haya en el mismo lugar de `local`, o por ''.
 * Sin `local`, devuelve la copia sin ninguna clave. Las claves nunca viajan en los ajustes compartidos.
 * Con `local`, conserva también lo que el servidor informó a este navegador: la copia compartida puede ser vieja.
 */
export function replaceApiKeys<T>(value: T, local?: unknown): T {
  if (Array.isArray(value)) return value.map((item) => replaceApiKeys(item)) as T;
  if (value === null || typeof value !== 'object') return value;

  const localRecord = (local && typeof local === 'object' ? local : {}) as Record<string, unknown>;
  const isProvider = 'apiKey' in value || 'apiKey' in localRecord;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'apiKey' || (local && isProvider && LOCAL_FIELDS.includes(key))) continue;
    result[key] = replaceApiKeys(item, localRecord[key]);
  }
  if (isProvider) {
    for (const key of LOCAL_FIELDS) if (key in localRecord) result[key] = localRecord[key];
    result.apiKey = localRecord.apiKey || '';
  }
  return result as T;
}
