import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SAMPLE_MEMBER_ID } from './sampleData';
import type { SaveResult } from './store';
import { supabase } from './supabaseClient';
import { recordEvent } from './usage';
import { checkDisplayName } from './validation';

/**
 * Accounts have no email or password: signing up makes an anonymous Supabase
 * account, saved on this phone, with the name the person picks. Groups stay
 * private because joining one needs its invite code.
 */
export interface Auth {
  /** 'sample' when no Supabase project is configured: everyone is the sample user. */
  mode: 'sample' | 'supabase';
  /** False until the saved session has been checked. */
  ready: boolean;
  userId: string | null;
  /** Makes an account on this phone with this display name. */
  signUp(displayName: string): Promise<SaveResult>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(supabase === null);
  const [userId, setUserId] = useState<string | null>(null);
  // True between creating the account and saving its name, so the app doesn't
  // open (and ask for a name again) before the name is saved.
  const [signingUp, setSigningUp] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Token refreshes fire this too; setting the same id doesn't re-render.
      setUserId(session?.user.id ?? null);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const auth = useMemo<Auth>(() => {
    if (!supabase) {
      return { mode: 'sample', ready: true, userId: SAMPLE_MEMBER_ID, signUp: async () => ({ ok: true }) };
    }
    const client = supabase;
    return {
      mode: 'supabase',
      ready,
      userId: signingUp ? null : userId,
      async signUp(displayName) {
        const checked = checkDisplayName(displayName);
        if (!checked.ok) return checked;
        setSigningUp(true);
        try {
          const { data, error } = await client.auth.signInAnonymously();
          if (error || !data.user) {
            recordEvent('sign-up-failed'); // Sent once they do get in.
            return {
              ok: false,
              error:
                error?.status === 429
                  ? 'Too many new accounts from this network. Try again in an hour.'
                  : 'Couldn’t get you started. Check your connection and try again.',
            };
          }
          // If this fails, the app asks for the name again once it opens. Not an error here:
          // the account already exists, and trying again would make a second one.
          const saved = await client.from('profiles').insert({ id: data.user.id, display_name: checked.value });
          if (saved.error) {
            console.warn('Name not saved at sign-up; asking again', saved.error.message);
            recordEvent('sign-up-failed');
          }
          return { ok: true };
        } finally {
          setSigningUp(false);
        }
      },
    };
  }, [ready, userId, signingUp]);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
