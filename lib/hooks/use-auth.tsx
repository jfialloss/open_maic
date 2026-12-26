'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useRouter, usePathname } from 'next/navigation';
import { toast } from 'sonner';
import { rememberReturn, takeReturn } from '@/lib/utils/return-to';

const ALLOWED_DOMAINS = [
  'spearhead.global',
  'newman.education',
  'vitaprofamilia.org'
];

const ALLOWED_EMAILS = [
  'spearhead.ec@gmail.com',
  'tiendasfamilia2021@gmail.com'
];

export type UserRole = 'admin' | 'tutor' | 'student' | null;

interface AuthContextType {
  user: User | null;
  role: UserRole;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  loading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL;
  
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userEmail = firebaseUser.email || '';
        const domain = userEmail.split('@')[1];
        const isAllowedDomain = domain && ALLOWED_DOMAINS.includes(domain);
        const isAllowedEmail = ALLOWED_EMAILS.includes(userEmail);
        const isAdmin = adminEmail && userEmail === adminEmail;

        if (!isAdmin && !isAllowedDomain && !isAllowedEmail) {
          console.warn(`Access denied for email: ${userEmail}`);
          await auth.signOut();
          return;
        }

        setUser(firebaseUser);
        
        // Define Admin automatically based on environment variable
        if (adminEmail && firebaseUser.email === adminEmail) {
          setRole('admin');
          
          // Mantener al día los datos del admin. El rol no se escribe desde el navegador: las reglas de
          // Firestore lo impiden. El primer admin se asigna en la consola de Firebase.
          try {
            const adminRef = doc(db, 'users', firebaseUser.uid);
            const adminDoc = await getDoc(adminRef);
            if (adminDoc.data()?.role === 'admin') {
              await setDoc(adminRef, {
                email: firebaseUser.email,
                displayName: firebaseUser.displayName || 'Admin'
              }, { merge: true });
            } else {
              console.warn("Admin account has no role 'admin' in Firestore; set it from the Firebase console.");
            }
          } catch (e) {
            console.error('Failed to sync admin to Firestore DB:', e);
          }

          if (pathname === '/login') {
            router.push(takeReturn());
          }
        } else {
          // For non-admins, read role from Firestore
          try {
            const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
            const data = userDoc.data();
            // Un documento sin rol (creado por la sincronización del perfil) también pasa por el registro
            if (data?.role) {
              setRole(data.role as UserRole);
              
              if (data.displayName !== firebaseUser.displayName && firebaseUser.displayName) {
                try {
                  await setDoc(doc(db, 'users', firebaseUser.uid), {
                    displayName: firebaseUser.displayName
                  }, { merge: true });
                } catch(e) {
                  console.error('Failed to sync displayName', e);
                }
              }
              if (pathname === '/login' || pathname === '/onboarding') {
                router.push(takeReturn());
              }
            } else {
              setRole(null);
              // If they don't have a role and are not already in onboarding, redirect
              if (pathname !== '/onboarding') {
                router.push('/onboarding');
              }
            }
          } catch (error) {
            console.error('Error fetching user role from Firestore:', error);
          }
        }
      } else {
        setUser(null);
        setRole(null);
        // Public routes allowed without auth (e.g. login itself!)
        if (pathname !== '/login' && pathname !== '/onboarding') {
           // Maybe we want to allow viewing classes without login? 
           // For now, OpenMAIC requires login.
           rememberReturn();
           router.push('/login');
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [adminEmail, pathname, router]);

  return (
    <AuthContext.Provider value={{ user, role, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
