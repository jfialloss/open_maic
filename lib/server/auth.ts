import * as admin from 'firebase-admin';
import { isAllowedEmail } from '@/lib/auth/allowed-emails';
import { apiError } from '@/lib/server/api-response';

// Initialize Firebase Admin App if not already initialized
if (!admin.apps.length) {
  try {
    // Attempt to use the default service account (available in Cloud Run / App Engine)
    // or from FIREBASE_SERVICE_ACCOUNT_KEY env var
    const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

    if (serviceAccountKey) {
      const serviceAccount = JSON.parse(serviceAccountKey);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    } else {
      admin.initializeApp();
    }
  } catch (error) {
    console.error('Firebase Admin initialization error', error);
  }
}

export interface AuthContext {
  uid: string;
  email?: string;
  role?: string;
}

/**
 * Validates the Authorization header of a request and that the account is a verified, allowed email
 * Returns the decoded token if valid, throws an error if invalid
 */
export async function authenticateRequest(req: Pick<Request, 'headers'>): Promise<AuthContext> {
  const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Missing or invalid Authorization header');
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    
    if (!decodedToken.email_verified || !isAllowedEmail(decodedToken.email)) {
      throw new Error('Account not allowed');
    }

    // Optional: Extract custom claims like role if you use them
    const role = decodedToken.role || 'user';
    
    return {
      uid: decodedToken.uid,
      email: decodedToken.email,
      role: role,
    };
  } catch (error) {
    console.error('Token verification failed:', error);
    throw new Error('Unauthorized');
  }
}

/** Returns a 401 response when the request has no valid session, or null when it may continue */
export async function rejectUnauthenticated(req: Pick<Request, 'headers'>) {
  try {
    await authenticateRequest(req);
    return null;
  } catch {
    return apiError('UNAUTHORIZED', 401, 'Unauthorized request');
  }
}
