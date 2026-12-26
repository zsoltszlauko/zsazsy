import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { CATS, SOURCES, money, useTheme } from '../lib/theme';
import { Button, Card, Chip, H1, H2, Muted, notify } from '../components/ui';
import { Approvals } from './SalonHome';

const FOUNDING_SPOTS = 13;
const monthStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);
const isoDay = (d) => d.toISOString().slice(0, 10);

// Your own control room: who signed up and from where, what got booked,
// what ads cost per real user, new salons to approve, and app settings.
export default function AdminHome({ onBack }) {
  const t = useTheme();
  const [range, setRange] = useState('month'); // week | month | all
  const [profiles, setProfiles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [salons, setSalons] = useState([]);
  const [spend, setSpend] = useState({});
  const [settings, setSettings] = useState({ cancel_hours: 3, verified_reviews_only: true });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const m = isoDay(monthStart());
    const [p, b, s, a, st] = await Promise.all([
      supabase.from('profiles').select('id,name,source,role,created_at').order('created_at', { ascending: false }),
      supabase.from('bookings').select('id,client_id,salon_id,status,price_cents,from_freed,created_at,starts_at'),
      supabase.from('salons').select('id,name,category,city,approved,is_sample,created_at').order('created_at'),
      supabase.from('ad_spend').select('*').eq('month', m),
      supabase.from('settings').select('*'),
    ]);
    if (p.error) { notify('Couldn’t load', p.error.message); return; }
    setProfiles(p.data); setBookings(b.data || []); setSalons(s.data || []);
    setSpend(Object.fromEntries((a.data || []).map((x) => [x.source, String(x.amount_cents / 100)])));
    const o = Object.fromEntries((st.data || []).map((x) => [x.key, x.value]));
    setSettings({ cancel_hours: o.cancel_hours ?? 3, verified_reviews_only: o.verified_reviews_only ?? true });
  }, []);
  useEffect(() => { load(); }, [load]);

  const since = range === 'week' ? Date.now() - 7 * 86400e3 : range === 'month' ? monthStart().getTime() : 0;
  const clients = useMemo(() => profiles.filter((p) => p.role === 'client' && new Date(p.created_at).getTime() >= since), [profiles, since]);
  const inRange = useMemo(() => bookings.filter((b) => new Date(b.created_at).getTime() >= since), [bookings, since]);
  const booked = inRange.filter((b) => b.status !== 'cancelled');
  const freed = booked.filter((b) => b.from_freed);
  const cancelled = inRange.filter((b) => b.status === 'cancelled');
  const bookers = new Set(bookings.map((b) => b.client_id));

  const bySource = useMemo(() => SOURCES.map((src) => {
    const people = clients.filter((p) => (p.source || 'Other') === src);
    const ids = new Set(people.map((p) => p.id));
    const theirBookings = booked.filter((b) => ids.has(b.client_id));
    return { src, users: people.length, booked: people.filter((p) => bookers.has(p.id)).length, bookings: theirBookings.length, value: theirBookings.reduce((x, b) => x + b.price_cents, 0) };
  }), [clients, booked, bookers]);

  const realSalons = salons.filter((s) => !s.is_sample);
  const liveReal = realSalons.filter((s) => s.approved);

  async function saveSpend() {
    setSaving(true);
    const m = isoDay(monthStart());
    const rows = SOURCES.map((src) => ({ source: src, month: m, amount_cents: Math.round((parseFloat(spend[src]) || 0) * 100) }));
    const { error } = await supabase.from('ad_spend').upsert(rows);
    setSaving(false);
    if (error) notify('Couldn’t save', error.message); else notify('Saved', 'Ad spend for this month is saved.');
  }

  async function saveSetting(key, value) {
    setSettings((s) => ({ ...s, [key]: value }));
    const { error } = await supabase.from('settings').upsert({ key, value });
    if (error) notify('Couldn’t save', error.message);
  }

  const cell = { flex: 1, color: t.text, fontSize: 14 };
  const head = { flex: 1, color: t.muted, fontSize: 12, fontWeight: '700' };
  const spendInput = { width: 74, height: 34, borderRadius: 8, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 8, fontSize: 14 };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 14, paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={t.brand} />}>
      <Pressable onPress={onBack} hitSlop={10} style={{ alignSelf: 'flex-start' }}><Text style={{ color: t.brand, fontSize: 16, fontWeight: '600' }}>‹ Back to free times</Text></Pressable>
      <H1>Admin</H1>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip small label="This week" on={range === 'week'} onPress={() => setRange('week')} />
        <Chip small label="This month" on={range === 'month'} onPress={() => setRange('month')} />
        <Chip small label="All time" on={range === 'all'} onPress={() => setRange('all')} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Stat label="New users" value={clients.length} />
        <Stat label="Users who booked" value={clients.filter((p) => bookers.has(p.id)).length} />
        <Stat label="Bookings" value={booked.length} />
        <Stat label="From freed slots" value={freed.length} />
        <Stat label="Cancellations" value={cancelled.length} />
        <Stat label="Booked value" value={money(booked.reduce((x, b) => x + b.price_cents, 0))} />
      </View>

      <Approvals onChanged={load} />

      <Card style={{ gap: 10 }}>
        <H2>Where users come from</H2>
        <Muted>Enter what you spent on ads this month to see the cost of each real user. Guests count once they give their name.</Muted>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Text style={[head, { flex: 1.6 }]}>Source</Text><Text style={head}>Users</Text><Text style={head}>Booked</Text>
          <Text style={[head, { flex: 1.3 }]}>Spent $</Text><Text style={head}>Per user</Text>
        </View>
        {bySource.map((r) => {
          const sp = parseFloat(spend[r.src]) || 0;
          return (
            <View key={r.src} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[cell, { flex: 1.6 }]} numberOfLines={1}>{r.src}</Text>
              <Text style={cell}>{r.users}</Text>
              <Text style={cell}>{r.booked}</Text>
              <View style={{ flex: 1.3 }}>
                <TextInput value={spend[r.src] ?? ''} onChangeText={(v) => setSpend((s) => ({ ...s, [r.src]: v.replace(/[^0-9.]/g, '') }))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={t.muted} style={spendInput} />
              </View>
              <Text style={[cell, { fontWeight: '700' }]}>{sp && r.users ? money(Math.round((sp / r.users) * 100)) : '–'}</Text>
            </View>
          );
        })}
        <Button kind="secondary" label={saving ? 'Saving…' : 'Save ad spend'} onPress={saveSpend} disabled={saving} />
      </Card>

      <Card style={{ gap: 8 }}>
        <H2>Salons</H2>
        <Muted>{liveReal.length} live · {realSalons.length - liveReal.length} waiting · founding spots used {Math.min(FOUNDING_SPOTS, liveReal.length)} of {FOUNDING_SPOTS}</Muted>
        {realSalons.length === 0 && <Muted>No real salons yet. The 16 sample salons are hidden here.</Muted>}
        {realSalons.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, color: t.text }}>{s.name} <Text style={{ color: t.muted }}>· {CATS.find((c) => c[0] === s.category)?.[1]} · {s.city}</Text></Text>
            <Text style={{ color: s.approved ? t.brand : t.muted, fontSize: 12, fontWeight: '700' }}>
              {s.approved ? (liveReal.indexOf(s) < FOUNDING_SPOTS ? 'FOUNDING $19' : '$25') : 'WAITING'}
            </Text>
          </View>
        ))}
      </Card>

      <Card style={{ gap: 12 }}>
        <H2>Settings</H2>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, color: t.text }}>Free cancellation until (hours before)</Text>
          {[1, 3, 12, 24].map((h) => <Chip key={h} small label={String(h)} on={Number(settings.cancel_hours) === h} onPress={() => saveSetting('cancel_hours', h)} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, color: t.text }}>Only clients who visited can review</Text>
          <Switch value={!!settings.verified_reviews_only} onValueChange={(v) => saveSetting('verified_reviews_only', v)} trackColor={{ true: t.brand, false: t.line }} thumbColor="#FFFFFF" activeThumbColor="#FFFFFF" />
        </View>
      </Card>

      <Card style={{ gap: 6 }}>
        <H2>Newest users</H2>
        {profiles.filter((p) => p.role === 'client').slice(0, 15).map((p) => (
          <Text key={p.id} style={{ color: t.text }}>{p.name || 'Guest'} <Text style={{ color: t.muted }}>· {p.source || '–'} · {new Date(p.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{bookers.has(p.id) ? ' · booked' : ''}</Text></Text>
        ))}
        {!profiles.some((p) => p.role === 'client') && <Muted>No users yet.</Muted>}
      </Card>
    </ScrollView>
  );
}

function Stat({ label, value }) {
  const t = useTheme();
  return (
    <View style={{ width: '31%', flexGrow: 1, backgroundColor: t.card, borderRadius: 14, borderWidth: 1, borderColor: t.line, padding: 12 }}>
      <Text style={{ color: t.text, fontSize: 20, fontWeight: '700' }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}
