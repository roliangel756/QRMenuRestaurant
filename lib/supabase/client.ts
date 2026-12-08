'use client';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';

let browserClient: ReturnType<typeof createSupabaseClient<Database>> | null = null;

export function createClient() {
  if (browserClient) return browserClient;

  if (typeof window === 'undefined') {
    throw new Error('El cliente de Supabase del navegador no puede usarse en el servidor.');
  }

  browserClient = createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }
  );

  return browserClient;
}
