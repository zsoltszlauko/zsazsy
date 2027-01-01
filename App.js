import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from './src/lib/supabase';
import { useTheme } from './src/lib/theme';
import { useData } from './src/lib/useData';
import FreeSlots from './src/screens/FreeSlots';
import MyBookings from './src/screens/MyBookings';
import SalonHome from './src/screens/SalonHome';
import AdminHome from './src/screens/AdminHome';
import BookSheet from './src/components/BookSheet';
import FreedPopup from './src/components/FreedPopup';
import { Platform } from 'react-native';
import { notify } from './src/components/ui';
import AdminLogin, { ADMIN_EMAIL } from './src/components/AdminLogin';

export default function App() {
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const t = useTheme();
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={t.brand} /></View>;
  }
  return (
    <>
      <StatusBar style="auto" />
      <Main userId={session?.user.id ?? null} email={session?.user.email ?? null} />
    </>
  );
}

function Main({ userId, email }) {
  const t = useTheme();
  const data = useData();
  const [tab, setTab] = useState(Platform.OS === 'web' && typeof window !== 'undefined' && /[?&]salons\b/.test(window.location.search) ? 'salon' : 'slots');
  const [booking, setBooking] = useState(null); // { salon, start, opening }
  const [version, setVersion] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  // Count one visit per device per day (website only). Test links with ?v= are not counted.
  useEffect(() => {
    if (Platform.OS !== 'web' || /[?&]v=/.test(window.location.search)) return;
    try {
      // The owner's own devices are not counted: ?me or ?admin marks this device once.
      if (/[?&](me|admin)\b/.test(window.location.search)) localStorage.setItem('zs_me', '1');
      if (localStorage.getItem('zs_me')) return;
      let id = localStorage.getItem('zs_visitor');
      if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).slice(0, 36); localStorage.setItem('zs_visitor', id); }
      const ref = new URLSearchParams(window.location.search).get('ref');
      // Where they came from (only the site's name) and the device's time zone (a rough region). No IP, no city.
      let src = 'direct';
      try { const h = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; if (h && !/zsazsy\.com$/.test(h)) src = /instagram/.test(h) ? 'Instagram' : /facebook|fb\./.test(h) ? 'Facebook' : /google/.test(h) ? 'Google' : /tiktok/.test(h) ? 'TikTok' : /bing|duckduckgo|yahoo/.test(h) ? 'Search' : h.slice(0, 40); } catch (e) {}
      if (/[?&]ref=ig/i.test(window.location.search) || /Instagram/.test(navigator.userAgent)) src = 'Instagram';
      if (/FBAN|FBAV/.test(navigator.userAgent)) src = 'Facebook';
      let tz = null; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) {}
      supabase.from('visits').insert({ visitor: id, ref: ref ? ref.slice(0, 40) : null, src, tz: tz ? tz.slice(0, 40) : null }).then(() => {});
    } catch (e) { /* private mode: skip */ }
  }, []);
  // A pop-up tap (?open=<free time id>) opens that booking right away.
  useEffect(() => {
    if (Platform.OS !== 'web' || !data.openings?.length) return;
    const id = new URLSearchParams(window.location.search).get('open');
    if (!id) return;
    const o = data.openings.find((x) => String(x.id) === id);
    const salon = o && data.salons.find((x) => x.id === o.salon_id);
    if (salon) setBooking({ salon, start: null, opening: o });
    window.history.replaceState(null, '', window.location.pathname);
  }, [data.openings, data.salons]);
  // Back from Stripe's card page
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const q = window.location.search;
    if (/billing=ok/.test(q)) { notify('Thank you, dahling!', 'Your card is saved. Payments now go automatically each month.'); setTab('salon'); }
    if (/billing=/.test(q)) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  const [adminSalon, setAdminSalon] = useState(null);
  useEffect(() => {
    // Admin only when signed in with the admin email, never as a guest.
    if (!userId || (email || '').toLowerCase() !== ADMIN_EMAIL) { setIsAdmin(false); return; }
    supabase.from('profiles').select('role').eq('id', userId).single().then(({ data }) => { const a = data?.role === 'admin'; setIsAdmin(a); if (a && Platform.OS === 'web') { try { localStorage.setItem('zs_me', '1'); } catch (e) {} } });
  }, [userId, email]);
  const [adminLogin, setAdminLogin] = useState(Platform.OS === 'web' && /[?&]admin\b/.test(window.location.search));
  useEffect(() => { if (isAdmin && adminLogin) { setAdminLogin(false); setTab('admin'); window.history.replaceState(null, '', window.location.pathname); } }, [isAdmin]);
  // What she's looking for (from "first dibs"), to pop up only the times that fit her.
  const [prefs, setPrefs] = useState(null);
  useEffect(() => {
    if (!userId) { setPrefs(null); return; }
    supabase.from('alerts').select('categories,cities,active').eq('user_id', userId).maybeSingle().then(({ data }) => setPrefs(data));
  }, [userId, version]);
  const [popup, setPopup] = useState(null);
  useEffect(() => {
    const o = data.fresh;
    if (!o) return;
    data.clearFresh();
    if (tab === 'salon' || tab === 'adminSalon' || booking) return; // salons posting their own times don't need it
    if (new Date(o.starts_at) < new Date(Date.now() + 15 * 60000)) return;
    const s = data.salons.find((x) => x.id === o.salon_id);
    if (!s) return; // not a salon she can see
    if (prefs && prefs.active === false) return;
    if (prefs?.categories?.length && !prefs.categories.includes(s.category)) return;
    if (prefs?.cities?.length && !prefs.cities.includes(s.city)) return;
    setPopup({ salon: s, opening: o });
  }, [data.fresh]);

  const changed = () => { setVersion((v) => v + 1); data.reloadLive().catch(() => {}); };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        {adminLogin && !isAdmin && tab === 'slots' && <AdminLogin t={t} />}
        {tab === 'slots' && !adminLogin && <FreeSlots data={data} userId={userId} onBook={(salon, start, opening) => setBooking({ salon, start, opening })} onSalons={() => setTab('salon')} onAdmin={isAdmin ? () => setTab('admin') : null} />}
        {tab === 'mine' && <MyBookings userId={userId} version={version} onChanged={changed} />}
        {tab === 'admin' && <AdminHome myId={userId} onBack={() => setTab('slots')} onOpenSalon={(id) => { setAdminSalon(id); setTab('adminSalon'); }} />}
        {tab === 'adminSalon' && <SalonHome key={adminSalon} userId={userId} salonId={adminSalon} backLabel="‹ Back to admin" onBack={() => setTab('admin')} />}
        {tab === 'salon' && <SalonHome userId={userId} onBack={() => { setTab('slots'); data.refresh(); }} />}
      </View>
      <SafeAreaView edges={['bottom']} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6, borderTopWidth: 1, borderColor: t.gold, backgroundColor: t.card }}>
        {[['slots', 'Free times', '◷'], ['mine', 'My bookings', '♡']].map(([k, label, icon]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => { setTab(k); if (k === 'slots') data.refresh(); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26,
                backgroundColor: on ? t.brand : t.bg, borderWidth: 1, borderColor: on ? t.brand : t.gold, opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ fontSize: 22, color: on ? '#fff' : t.brand }}>{icon}</Text>
              <Text style={{ fontSize: 17, fontWeight: '700', color: on ? '#fff' : t.brand }}>{label}</Text>
            </Pressable>
          );
        })}
      </SafeAreaView>
      <FreedPopup item={popup} onClose={() => setPopup(null)} onBook={() => { setBooking({ salon: popup.salon, start: null, opening: popup.opening }); setPopup(null); }} />
      {booking && (
        <BookSheet
          {...booking}
          busy={data.busy}
          userId={userId}
          onClose={() => setBooking(null)}
          onBooked={changed}
        />
      )}
    </SafeAreaView>
  );
}
