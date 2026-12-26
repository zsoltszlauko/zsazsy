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
      <Main userId={session?.user.id ?? null} />
    </>
  );
}

function Main({ userId }) {
  const t = useTheme();
  const data = useData();
  const [tab, setTab] = useState('slots');
  const [booking, setBooking] = useState(null); // { salon, start, opening }
  const [version, setVersion] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSalon, setAdminSalon] = useState(null);
  useEffect(() => {
    if (!userId) { setIsAdmin(false); return; }
    supabase.from('profiles').select('role').eq('id', userId).single().then(({ data }) => setIsAdmin(data?.role === 'admin'));
  }, [userId]);
  const changed = () => { setVersion((v) => v + 1); data.reloadLive().catch(() => {}); };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'slots' && <FreeSlots data={data} userId={userId} onBook={(salon, start, opening) => setBooking({ salon, start, opening })} onSalons={() => setTab('salon')} onAdmin={isAdmin ? () => setTab('admin') : null} />}
        {tab === 'mine' && <MyBookings userId={userId} version={version} onChanged={changed} />}
        {tab === 'admin' && <AdminHome myId={userId} onBack={() => setTab('slots')} onOpenSalon={(id) => { setAdminSalon(id); setTab('adminSalon'); }} />}
        {tab === 'adminSalon' && <SalonHome key={adminSalon} userId={userId} salonId={adminSalon} backLabel="‹ Back to admin" onBack={() => setTab('admin')} />}
        {tab === 'salon' && <SalonHome userId={userId} onBack={() => { setTab('slots'); data.refresh(); }} />}
      </View>
      <SafeAreaView edges={['bottom']} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: t.line, backgroundColor: t.card }}>
        {[['slots', 'Free times', '◷'], ['mine', 'My bookings', '♡']].map(([k, label, icon]) => (
          <Pressable key={k} onPress={() => { setTab(k); if (k === 'slots') data.refresh(); }} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 8, gap: 2 }}>
            <Text style={{ fontSize: 22, color: tab === k ? t.brand : t.muted }}>{icon}</Text>
            <Text style={{ fontSize: 12, fontWeight: tab === k ? '700' : '500', color: tab === k ? t.brand : t.muted }}>{label}</Text>
          </Pressable>
        ))}
      </SafeAreaView>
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
