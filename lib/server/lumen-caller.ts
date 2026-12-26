import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTVerifyGetKey } from 'jose';

/** No hay claves compartidas: Google firma la identidad del servicio de Lumen y aquí se comprueba. */
const AUDIENCE = process.env.LUMEN_AUDIENCE || 'https://cordis.newman.education';
const CALLER = process.env.LUMEN_CALLER || 'lumen-run@sh-newman.iam.gserviceaccount.com';
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

/** Solo el servicio de Lumen. Un alumno o un tutor con sesión no pasa. */
export async function isLumen(authorization: string | null, keys: JWTVerifyGetKey = googleKeys) {
  const token = authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['RS256'],
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: AUDIENCE,
      requiredClaims: ['exp', 'iat', 'sub'],
    });
    return payload.email_verified === true && payload.email === CALLER;
  } catch (error) {
    // Sin las claves de Google no se sabe quién llama: se avisa como falla, no como rechazo
    const code = (error as { code?: string }).code ?? '';
    if (/^ERR_(JWT|JWS|JWKS_NO_MATCHING_KEY|JOSE_ALG|JOSE_NOT)/.test(code)) return false;
    throw error;
  }
}
