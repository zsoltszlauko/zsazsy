import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { billingState } from './billing';

// Sample salons are only for showing salons how it works: open the site with ?demo in the address.
export const DEMO = Platform.OS === 'web' && typeof window !== 'undefined' && /[?&]demo\b/.test(window.location.search);

// Loads salons, busy times for today and tomorrow, and the freed-up feed.
// The freed-up feed is live: when anyone cancels, every phone refreshes.
export function useData() {
  const [salons, setSalons] = useState([]);
  const [busy, setBusy] = useState([]);
  const [openings, setOpenings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const busyTimer = useRef(null);
  const [fresh, setFresh] = useState(null); // the newest opening that just appeared, for the popup

  const loadSalons = useCallback(async () => {
    const { data, error } = await supabase
      .from('salons')
      .select('id,name,category,city,address,note,lat,lng,chairs,timezone,is_sample,approved,trial_ends_at,sub_status,paid_until,stripe_subscription_id,pay_method,salon_hours(weekday,opens,closes),services(id,name,duration_min,price_cents,active),reviews(rating)')
      .eq('approved', true)
      .order('name');
    if (error) throw error;
    setSalons(data.filter((s) => (DEMO || !s.is_sample) && billingState(s).live).map((s) => ({ ...s, services: s.services.filter((v) => v.active).sort((a, b) => a.price_cents - b.price_cents) })));
  }, []);

  const loadLive = useCallback(async () => {
    const from = new Date(Date.now() - 12 * 3600e3), to = new Date(Date.now() + 3 * 86400e3);
    const [b, o] = await Promise.all([
      supabase.rpc('busy_between', { p_from: from.toISOString(), p_to: to.toISOString() }),
      supabase.from('openings').select('*').gt('starts_at', new Date(Date.now() + 15 * 60000).toISOString()).order('starts_at'),
    ]);
    if (b.error) throw b.error;
    if (o.error) throw o.error;
    setBusy(b.data);
    setOpenings(o.data);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      await Promise.all([loadSalons(), loadLive()]);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [loadSalons, loadLive]);

  useEffect(() => {
    refresh();
    const ch = supabase
      .channel('freed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'openings' }, (p) => {
        loadLive().catch(() => {});
        if (p.eventType === 'INSERT' && p.new) setFresh({ ...p.new, seenAt: Date.now() });
      })
      .subscribe();
    busyTimer.current = setInterval(() => loadLive().catch(() => {}), 60000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && loadLive().catch(() => {}));
    return () => { supabase.removeChannel(ch); clearInterval(busyTimer.current); sub.remove(); };
  }, [refresh, loadLive]);

  return { salons, busy, openings, loading, error, refresh, reloadLive: loadLive, fresh, clearFresh: () => setFresh(null) };
}

export function rating(salon) {
  const r = salon.reviews || [];
  if (!r.length) return null;
  return { avg: (r.reduce((a, x) => a + x.rating, 0) / r.length).toFixed(1), n: r.length };
}
