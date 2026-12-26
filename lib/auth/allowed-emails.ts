// Cuentas que pueden usar la plataforma (navegador y servidor).
// firestore.rules y storage.rules tienen su propia copia en isMember(): si cambia una, hay que cambiar las demás.
const ALLOWED_DOMAINS = ['spearhead.global', 'newman.education', 'vitaprofamilia.org'];

const ALLOWED_EMAILS = ['spearhead.ec@gmail.com', 'tiendasfamilia2021@gmail.com'];

export function isAllowedEmail(email?: string | null): boolean {
  const parts = (email || '').toLowerCase().split('@');
  if (parts.length !== 2 || !parts[0]) return false;
  return ALLOWED_DOMAINS.includes(parts[1]) || ALLOWED_EMAILS.includes(parts.join('@'));
}
