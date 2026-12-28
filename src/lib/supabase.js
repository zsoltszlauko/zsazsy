import { setupURLPolyfill } from 'react-native-url-polyfill';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

setupURLPolyfill();

// Public project address and publishable key. These are safe to ship inside the app:
// the database's own security rules decide what each person can see and change.
export const SUPABASE_URL = 'https://buxvxsinsdcociaemgnt.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_KGsNw1C4V-O-JHhUcr6eUg_5w9NWwwO';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: typeof window !== 'undefined' && !!window.location?.hash?.includes('access_token'),
  },
});
