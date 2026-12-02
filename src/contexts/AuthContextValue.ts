// src/contexts/AuthContextValue.ts
import React, { createContext, useContext } from 'react';

export type AppUser = { id: string; email: string; full_name?: string; phone?: string | null; role?: string; permissions?: string[] };
export type AppSession = { user: AppUser; expires_at?: number };

export type AuthContextValue = {
  user: AppUser | null;
  isAdmin: boolean;
  isStaff: boolean;
  role: string | null;
  loading: boolean;
  signInWithEmail: (email: string, password?: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAdmin: false,
  isStaff: false,
  role: null,
  loading: true,
  signInWithEmail: async () => { /* noop */ },
  signOut: async () => { /* noop */ },
});

export const useAuth = () => useContext(AuthContext);
