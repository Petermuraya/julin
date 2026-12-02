import React, { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { backend } from '@/lib/backend';
import { AuthContext, type AppSession, type AppUser, type AuthContextValue } from './AuthContextValue.ts';

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [session, setSession] = useState<AppSession | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const setUserRole = (nextUser: AppUser | null) => {
    const nextRole = nextUser?.role ?? null;
    setUser(nextUser); setRole(nextRole); setIsAdmin(nextRole === 'admin');
  };

  useEffect(() => {
    let mounted = true;

    // Set up auth state listener FIRST (synchronous callback only)
    const { data: { subscription } } = backend.auth.onAuthStateChange(
      (_event, newSession) => {
        if (!mounted) return;
        
        // Synchronous state updates only
        setSession(newSession);
        setUserRole(newSession?.user ?? null);
        
        setLoading(false);
      }
    );

    // THEN check for existing session
    backend.auth.getSession().then(({ data: { session: existingSession } }) => {
      if (!mounted) return;
      setSession(existingSession);
      setUserRole(existingSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithEmail = async (email: string, password?: string) => {
    if (password) {
      const { error } = await backend.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else {
      const { error } = await backend.auth.signInWithOtp({ email });
      if (error) throw error;
    }
  };

  const signOut = async () => {
    await backend.auth.signOut();
    setUser(null);
    setSession(null);
    setIsAdmin(false);
    setRole(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAdmin, isStaff: !!role, role, loading, signInWithEmail, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
