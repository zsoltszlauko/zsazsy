import AddToCalendar from '../components/AddToCalendar';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { fmtDay, fmtTime } from '../lib/slots';
import { money, useTheme } from '../lib/theme';
import { Card, H1, H2, Muted, confirmAsk, notify } from '../components/ui';

export default function MyBookings({ userId, version, onChanged }) {
  const t = useTheme();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) { setRows([]); setLoading(false); return; }
    const { data, error } = await supabase
      .from('bookings')
      .select('id,salon_id,starts_at,ends_at,price_cents,status,from_freed,salons(name,city,address,timezone),services(name),reviews(id,rating)')
      .eq('client_id', userId)
      .order('starts_at', { ascending: false })
      .limit(50);
    if (!error) setRows(data.map((b) => ({ ...b, reviews: b.reviews == null ? [] : [].concat(b.reviews) })));
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load, version]);

  async function cancel(b) {
    const ok = await confirmAsk(
      'Can’t make it, dahling?',
      `${b.services.name} at ${b.salons.name}, ${fmtDay(b.starts_at, b.salons.timezone)} ${fmtTime(b.starts_at, b.salons.timezone)}. Another mama can grab it right away.`,
      'Free it up', 'Keep it',
    );
    if (!ok) return;
    const { error } = await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', b.id);
    if (error) notify('Couldn’t cancel', error.message);
    load(); onChanged?.();
  }

  async function rate(b, stars) {
    const { error } = await supabase.from('reviews').insert({ booking_id: b.id, salon_id: b.salon_id, client_id: userId, rating: stars });
    if (error) notify('Couldn’t save', error.message);
    load(); onChanged?.();
  }

  const now = Date.now();
  const upcoming = rows.filter((b) => b.status === 'booked' && new Date(b.ends_at) > now).reverse();
  const past = rows.filter((b) => !(b.status === 'booked' && new Date(b.ends_at) > now));

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={t.brand} />}>
      <H1>My bookings</H1>
      {!loading && !rows.length && <Card><Muted>No bookings yet, dahling. A mama deserves an hour for herself. Grab one from Free times.</Muted></Card>}

      {upcoming.length > 0 && <H2 style={{ marginTop: 8 }}>Coming up</H2>}
      {upcoming.map((b) => (
        <Card key={b.id}>
          <Text style={{ color: t.text, fontSize: 22, fontWeight: '700' }}>{fmtDay(b.starts_at, b.salons.timezone)}, {fmtTime(b.starts_at, b.salons.timezone)}</Text>
          <Text style={{ color: t.text, fontSize: 16, marginTop: 4 }}>{b.services.name} · {money(b.price_cents)}</Text>
          <Muted>{b.salons.name} · {b.salons.address}</Muted>
          <View style={{ marginTop: 12 }}><AddToCalendar compact booking={{ id: b.id, start: b.starts_at, end: b.ends_at, service: b.services.name, salon: b.salons.name, address: b.salons.address, city: b.salons.city }} /></View>
          <Pressable onPress={() => cancel(b)} style={{ marginTop: 12, alignSelf: 'flex-start' }}>
            <Text style={{ color: t.brand, fontWeight: '700', fontSize: 15 }}>Can’t make it? Free up my slot</Text>
          </Pressable>
        </Card>
      ))}

      {past.length > 0 && <H2 style={{ marginTop: 8 }}>Past</H2>}
      {past.map((b) => {
        const canRate = b.status !== 'cancelled' && new Date(b.ends_at) < now && !b.reviews?.length;
        return (
          <Card key={b.id} style={{ opacity: b.status === 'cancelled' ? 0.6 : 1 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{b.salons.name}</Text>
            <Muted>{b.services.name} · {fmtDay(b.starts_at, b.salons.timezone)} {fmtTime(b.starts_at, b.salons.timezone)}{b.status === 'cancelled' ? ' · cancelled' : ''}</Muted>
            {canRate && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
                <Text style={{ color: t.text, marginRight: 4 }}>Rate your visit</Text>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} onPress={() => rate(b, n)} hitSlop={6} accessibilityLabel={`${n} stars`}>
                    <Text style={{ fontSize: 26, color: '#D9A520' }}>☆</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {b.reviews?.length > 0 && <Text style={{ color: '#D9A520', marginTop: 6 }}>{'★'.repeat(b.reviews[0].rating)}</Text>}
          </Card>
        );
      })}
      {userId && <Pressable onPress={async () => { if (await confirmAsk('Sign out?', 'In this test version you’ll start again as a new guest, and your current bookings won’t show here any more.', 'Sign out')) supabase.auth.signOut(); }} style={{ marginTop: 30, alignSelf: 'center' }}>
        <Text style={{ color: t.muted, fontSize: 14, textDecorationLine: 'underline' }}>Sign out</Text>
      </Pressable>}
    </ScrollView>
  );
}
