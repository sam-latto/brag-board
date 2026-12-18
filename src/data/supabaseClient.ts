import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Set these in .env.local (see .env.example). Only the public anon key belongs
// here: it's designed to be in the app, and Row Level Security protects the data.
// Never put the service_role / secret key in this app.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** The Supabase client, or null when no project is configured (the app then uses sample data). */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
