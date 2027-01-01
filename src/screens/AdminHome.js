import { useCallback, useEffect, useMemo, useState } from 'react';
import PushCard from '../components/PushCard';
import { Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { CATS, SOURCES, money, useTheme } from '../lib/theme';
import { Button, Card, Chip, H1, H2, Muted, confirmAsk, notify } from '../components/ui';
import { Approvals } from './SalonHome';
import { TIMEZONES, lookUpCity, reloadCities, useCities } from '../lib/cities';

import { AUTO_PAY, FOUNDING_SPOTS, PRICES } from '../lib/pricing';
import { billingState, priceAmount, zelleMemo } from '../lib/billing';
const monthStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);
const isoDay = (d) => d.toISOString().slice(0, 10);

// Your own control room: who signed up and from where, what got booked,
// what ads cost per real user, new salons to approve, and app settings.
export default function AdminHome({ onBack, onOpenSalon, myId }) {
  const t = useTheme();
  const [range, setRange] = useState('month'); // week | month | all
  const [profiles, setProfiles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [salons, setSalons] = useState([]);
  const [spend, setSpend] = useState({});
  const [settings, setSettings] = useState({ cancel_hours: 3, verified_reviews_only: true });
  const [saving, setSaving] = useState(false);
  const [showSamples, setShowSamples] = useState(false);
  const [bookList, setBookList] = useState([]);
  const [alerts, setAlerts] = useState([]);

  const load = useCallback(async () => {
    const m = isoDay(monthStart());
    const [p, b, s, a, st] = await Promise.all([
      supabase.from('profiles').select('id,name,source,role,created_at,is_test').order('created_at', { ascending: false }),
      supabase.from('bookings').select('id,client_id,salon_id,status,price_cents,from_freed,created_at,starts_at'),
      supabase.from('salons').select('id,owner_id,name,category,city,approved,is_sample,billing,created_at,approved_at,trial_ends_at,is_founding,sub_status,paid_until,canceled_at,stripe_subscription_id,pay_method').order('created_at'),
      supabase.from('ad_spend').select('*').eq('month', m),
      supabase.from('settings').select('*'),
    ]);
    const bl = await supabase.from('bookings').select('id,status,starts_at,price_cents,from_freed,client_id,salons(name,timezone),services(name)').order('starts_at', { ascending: false }).limit(40);
    const al = await supabase.from('alerts').select('*').order('created_at', { ascending: false });
    if (p.error) { notify('Couldn’t load', p.error.message); return; }
    // Test accounts (is_test) are left out of every list and number.
    const testIds = new Set(p.data.filter((x) => x.is_test).map((x) => x.id));
    setAlerts((al.data || []).filter((x) => !testIds.has(x.user_id)));
    setBookList((bl.data || []).filter((x) => !testIds.has(x.client_id)));
    setProfiles(p.data.filter((x) => !x.is_test)); setBookings((b.data || []).filter((x) => !testIds.has(x.client_id))); setSalons((s.data || []).filter((x) => !testIds.has(x.owner_id)));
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
  const emailBy = Object.fromEntries(alerts.filter((a) => a.email).map((a) => [a.user_id, a.email]));
  const alertBy = Object.fromEntries(alerts.map((a) => [a.user_id, a]));
  const women = profiles.filter((p) => p.role === 'client' && (p.name || emailBy[p.id]));
  const salonList = salons.filter((x) => !x.is_sample).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const ownerName = Object.fromEntries(profiles.map((p) => [p.id, p.name]));
  const salonBy = {};
  salons.filter((x) => !x.is_sample && x.owner_id).forEach((x) => { salonBy[x.owner_id] = salonBy[x.owner_id] ? salonBy[x.owner_id] + ', ' + x.name : x.name; });
  const srcLabel = (v) => !v ? 'no source' : v.startsWith('salon:') ? 'Salon flyer' : v.startsWith('friend:') ? 'Friend' : v;

  const bySource = useMemo(() => SOURCES.map((src) => {
    const srcOf = (p) => (p.source || '').startsWith('salon:') ? 'Salon flyer' : (p.source || '').startsWith('friend:') ? 'Friend' : (p.source || 'Other');
    const people = clients.filter((p) => srcOf(p) === src);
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

  async function setBookingStatus(b, status) {
    if (b.status === status) return;
    const patch = { status, ...(status === 'cancelled' ? { cancelled_at: new Date().toISOString() } : {}) };
    const { error } = await supabase.from('bookings').update(patch).eq('id', b.id);
    if (error) notify('Couldn’t change', error.message); else load();
  }

  async function setRole(p, role) {
    if (p.role === role) return;
    if (p.id === myId && role !== 'admin') {
      const ok = await confirmAsk('Remove your own admin rights?', 'You won’t see this page any more, and only another admin can give the rights back.', 'Remove');
      if (!ok) return;
    }
    const { error } = await supabase.from('profiles').update({ role }).eq('id', p.id);
    if (error) notify('Couldn’t change', error.message); else load();
  }

  const cell = { flex: 1, color: t.text, fontSize: 14 };
  const head = { flex: 1, color: t.muted, fontSize: 12, fontWeight: '700' };
  const spendInput = { width: 74, height: 34, borderRadius: 8, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 8, fontSize: 14 };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 14, paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={t.brand} />}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={onBack} hitSlop={10}><Text style={{ color: t.brand, fontSize: 16, fontWeight: '600' }}>‹ Back to free times</Text></Pressable>
        <Pressable hitSlop={10} onPress={async () => { if (await confirmAsk('Sign out of admin?', 'You’ll leave the admin account on this device. To be admin here again, the admin role has to be given to the new account.', 'Sign out')) { await supabase.auth.signOut(); onBack(); } }}>
          <Text style={{ color: t.muted, fontSize: 15, textDecorationLine: 'underline' }}>Sign out</Text>
        </Pressable>
      </View>
      <H1>Admin</H1>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <BigStat label="Registered salons" value={realSalons.length} sub={`${realSalons.filter((x) => x.is_founding).length} of ${FOUNDING_SPOTS} founding · ${liveReal.length} live`} />
        <BigStat label="Registered women" value={profiles.filter((x) => x.role === 'client').length} sub={`${profiles.filter((x) => x.role === 'client' && new Date(x.created_at).toDateString() === new Date().toDateString()).length} today · ${profiles.filter((x) => x.role === 'client' && Date.now() - new Date(x.created_at).getTime() < 7 * 864e5).length} this week · ${profiles.filter((x) => x.role === 'client' && bookers.has(x.id)).length} booked · ${alerts.filter((a) => a.active).length} on first dibs`} />
      </View>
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
        <Stat label="On first-dibs list" value={alerts.filter((a) => a.active).length} />
        <Stat label="Booked value" value={money(booked.reduce((x, b) => x + b.price_cents, 0))} />
      </View>

      <Card style={{ gap: 8, borderColor: '#8E1B32', borderWidth: 2 }}>
        <H2>💋 Women who signed up ({women.length})</H2>
        <Muted>Newest first. Name, email, what they love, where and when.</Muted>
        {women.slice(0, 200).map((p) => {
          const al = alertBy[p.id];
          const picks = al ? [al.categories?.length ? al.categories.join(', ') : 'any service', al.cities?.length ? al.cities.join(', ') : 'any city', al.times?.length ? al.times.join(', ') : 'any time'].join(' · ') : 'no picks yet';
          return (
            <View key={p.id} style={{ gap: 3, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.line }}>
              <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{p.name || 'No name'}</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>
                {new Date(p.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                {emailBy[p.id] ? ` · ${emailBy[p.id]}` : ''} · {srcLabel(p.source)}{bookers.has(p.id) ? ' · booked' : ''}
              </Text>
              <Text style={{ color: t.text, fontSize: 13 }}>{picks}</Text>
            </View>
          );
        })}
        {!women.length && <Muted>No women signed up yet.</Muted>}
      </Card>

      <Card style={{ gap: 8, borderColor: t.gold, borderWidth: 2 }}>
        <H2>✂︎ Salons who signed up ({salonList.length})</H2>
        <Muted>Newest first. Salon, owner, city and status.</Muted>
        {salonList.map((x) => (
          <View key={x.id} style={{ gap: 3, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.line }}>
            <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{x.name}</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>
              {new Date(x.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
              {' · '}{x.city}{x.category ? ` · ${x.category}` : ''}{ownerName[x.owner_id] ? ` · ${ownerName[x.owner_id]}` : ''}
            </Text>
            <Text style={{ color: x.approved ? '#2E7D4F' : t.brand, fontSize: 13, fontWeight: '700' }}>{x.approved ? '✓ Approved' : '⏳ Waiting for approval'}{x.is_founding ? ' · Founding' : ''}</Text>
          </View>
        ))}
        {!salonList.length && <Muted>No salons signed up yet.</Muted>}
      </Card>

      <PushCard userId={myId} admin />
      <Visitors />

      <Approvals onChanged={load} />

      <Card style={{ gap: 8 }}>
        <H2>First dibs list</H2>
        <Muted>Moms who asked to hear when a time frees up. When a salon in their city posts a time, these are the people to tell.</Muted>
        {alerts.length === 0 && <Muted>Nobody yet.</Muted>}
        {alerts.slice(0, 30).map((a) => {
          const who = profiles.find((p) => p.id === a.user_id);
          return (
            <View key={a.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.line }}>
              <Text style={{ color: t.text }}><Text style={{ fontWeight: '700' }}>{who?.name || 'Guest'}</Text> · {a.email}</Text>
              <Muted>{[a.categories.map((k) => CATS.find((c) => c[0] === k)?.[1]).join(', ') || 'Anything', a.cities.join(', ') || 'Any city', a.times.join(', ') || 'Any time'].join(' · ')}{who?.source ? ` · ${who.source}` : ''}</Muted>
            </View>
          );
        })}
      </Card>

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

      <SubscriptionStats salons={realSalons.filter((s) => s.approved)} />
      <ZellePayments salons={realSalons.filter((s) => s.approved && (s.pay_method === 'zelle' || (!AUTO_PAY && !s.stripe_subscription_id)))} onChanged={load} />

      <Card style={{ gap: 8 }}>
        <H2>Salons</H2>
        <Muted>{liveReal.length} live · {realSalons.length - liveReal.length} waiting · founding spots used {Math.min(FOUNDING_SPOTS, realSalons.filter((s) => s.is_founding).length)} of {FOUNDING_SPOTS}. Tap a salon to change anything: prices, hours, free times, details, visibility.</Muted>
        {liveReal.length > 0 && (() => {
          let mo = 0, yr = 0;
          liveReal.forEach((s) => { const tier = s.is_founding ? 'founding' : 'regular'; if (s.billing === 'yearly') yr += PRICES[tier].yearly; else mo += PRICES[tier].monthly; });
          return <Text style={{ color: t.text, fontWeight: '700' }}>After the free months: ${mo}/month + ${yr}/year in yearly plans (before tax)</Text>;
        })()}
        {realSalons.length === 0 && <Muted>No real salons yet.</Muted>}
        {[...realSalons, ...(showSamples ? salons.filter((s) => s.is_sample) : [])].map((s) => (
          <Pressable key={s.id} onPress={() => onOpenSalon(s.id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ flex: 1, color: t.text }}>{s.name} <Text style={{ color: t.muted }}>· {CATS.find((c) => c[0] === s.category)?.[1]} · {s.city}</Text></Text>
            <Text style={{ color: s.approved ? t.brand : t.muted, fontSize: 12, fontWeight: '700' }}>
              {s.is_sample ? (s.approved ? 'SAMPLE' : 'HIDDEN') : s.approved ? (() => { const tier = s.is_founding ? 'founding' : 'regular'; const p = s.billing === 'yearly' ? `$${PRICES[tier].yearly}/YR` : `$${PRICES[tier].monthly}/MO`; const ph = billingState(s).phase; const tag = { trial: 'FREE', active: 'PAYING', past_due: 'BEHIND', expired: 'DIDN’T BUY', canceled: 'LEFT' }[ph] || ''; return `${tag} · ${tier === 'founding' ? 'FOUNDING ' : ''}${p}`; })() : 'WAITING'}
            </Text>
            <Text style={{ color: t.muted, fontSize: 18 }}>›</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => setShowSamples((v) => !v)}><Text style={{ color: t.brand, fontWeight: '700' }}>{showSamples ? 'Hide sample salons' : `Show sample salons (${salons.filter((s) => s.is_sample).length})`}</Text></Pressable>
      </Card>

      <Card style={{ gap: 8 }}>
        <H2>Bookings</H2>
        <Muted>Newest first. Change the status of any booking.</Muted>
        {bookList.length === 0 && <Muted>No bookings yet.</Muted>}
        {bookList.map((b) => {
          const who = profiles.find((p) => p.id === b.client_id)?.name || 'Guest';
          const when = new Date(b.starts_at).toLocaleString('en-US', { timeZone: b.salons?.timezone || 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
          return (
            <View key={b.id} style={{ gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.line }}>
              <Text style={{ color: t.text }}>{when} · <Text style={{ fontWeight: '700' }}>{who}</Text></Text>
              <Muted>{b.salons?.name} · {b.services?.name} · {money(b.price_cents)}{b.from_freed ? ' · freed slot' : ''}</Muted>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {[['booked', 'Booked'], ['completed', 'Done'], ['no_show', 'No-show'], ['cancelled', 'Cancelled']].map(([k, l]) => (
                  <Chip key={k} small label={l} on={b.status === k} onPress={() => setBookingStatus(b, k)} />
                ))}
              </View>
            </View>
          );
        })}
      </Card>

      <CitiesAdmin salons={salons} />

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

    </ScrollView>
  );
}

// Website visitors: one per device per day.
// A device's time zone as a rough region name.
function tzName(z) {
  const m = { 'America/Chicago': 'Texas / Central US', 'America/New_York': 'East US', 'America/Denver': 'Mountain US', 'America/Phoenix': 'Arizona', 'America/Los_Angeles': 'West US', 'Europe/Budapest': 'Hungary' };
  return m[z] || z.split('/').pop().replace(/_/g, ' ');
}
function Visitors() {
  const t = useTheme();
  const [v, setV] = useState(null);
  useEffect(() => { supabase.rpc('visit_stats').then(({ data }) => data && setV(data)); }, []);
  if (!v) return null;
  const max = Math.max(1, ...v.days.map((d) => d.n));
  return (
    <Card style={{ gap: 10 }}>
      <H2>Website visitors</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Stat label="Today" value={v.today} />
        <Stat label="Last 7 days" value={v.week} />
        <Stat label="Last 30 days" value={v.month} />
        <Stat label="All time" value={v.total} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 90 }}>
        {v.days.map((d) => (
          <View key={d.day} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Text style={{ color: t.muted, fontSize: 10 }}>{d.n || ''}</Text>
            <View style={{ width: '100%', height: Math.max(2, (d.n / max) * 60), backgroundColor: t.brand, borderRadius: 4, opacity: d.n ? 1 : 0.25 }} />
            <Text style={{ color: t.muted, fontSize: 9 }}>{new Date(d.day + 'T12:00:00').getDate()}</Text>
          </View>
        ))}
      </View>
      <Muted style={{ fontSize: 12 }}>Unique devices per day, Texas time. Last 14 days.</Muted>
      <View style={{ gap: 2 }}>
        {[...v.days].reverse().map((d, i) => (
          <View key={'r' + d.day} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.line }}>
            <Text style={{ color: t.text, fontSize: 15, fontWeight: i === 0 ? '700' : '400' }}>{i === 0 ? 'Today · ' : ''}{new Date(d.day + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
            <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{d.n}</Text>
          </View>
        ))}
      </View>
      {(v.sources || []).length > 0 && <Text style={{ color: t.text, fontSize: 14 }}><Text style={{ fontWeight: '700' }}>Came from (7 days): </Text>{v.sources.map((x) => `${x.name} ${x.n}`).join(' · ')}</Text>}
      {(v.zones || []).length > 0 && <Text style={{ color: t.text, fontSize: 14 }}><Text style={{ fontWeight: '700' }}>Region (7 days): </Text>{v.zones.map((x) => `${tzName(x.name)} ${x.n}`).join(' · ')}</Text>}
    </Card>
  );
}

function BigStat({ label, value, sub }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.card, borderRadius: 16, borderWidth: 2, borderColor: t.gold, padding: 14, gap: 2 }}>
      <Text style={{ color: t.gold, fontSize: 34, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>{label}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{sub}</Text>
    </View>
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

// Cities: add a new one, or switch one on or off. Switched-off cities disappear from the app for everyone.
function CitiesAdmin({ salons }) {
  const t = useTheme();
  const list = useCities(true);
  const [name, setName] = useState('');
  const [state, setState] = useState('TX');
  const [tz, setTz] = useState('America/Chicago');
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = { height: 44, borderRadius: 10, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 12, fontSize: 15 };

  async function find() {
    if (!name.trim()) return;
    setBusy(true); setFound(null);
    try {
      const r = await lookUpCity(name.trim(), state.trim());
      if (!r) notify('Not found', 'Check the spelling of the city and the state.'); else { setFound(r); if (TIMEZONES.some((z) => z[0] === r.timezone)) setTz(r.timezone); }
    } catch (e) { notify('Couldn’t look it up', e.message); }
    setBusy(false);
  }
  async function add() {
    setBusy(true);
    const { error } = await supabase.from('cities').insert({ name: name.trim(), state: state.trim().toUpperCase(), lat: found.lat, lng: found.lng, timezone: tz, active: true });
    setBusy(false);
    if (error) { notify('Couldn’t add', error.message); return; }
    notify('City added', `${name.trim()} is now live in the app.`);
    setName(''); setFound(null); reloadCities();
  }
  async function toggleCity(c, active) {
    const { error } = await supabase.from('cities').update({ active }).eq('id', c.id);
    if (error) notify('Couldn’t change', error.message); else reloadCities();
  }

  return (
    <Card style={{ gap: 10 }}>
      <H2>Cities</H2>
      <Muted>Switch a city off and it disappears from the app. Its salons stay saved.</Muted>
      {list.map((c) => {
        const n = salons.filter((s) => s.city === c.name && !s.is_sample).length;
        return (
          <View key={c.id || c.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
            <Text style={{ flex: 1, color: t.text }}>{c.name}, {c.state} <Text style={{ color: t.muted }}>· {TIMEZONES.find((z) => z[0] === c.timezone)?.[1] || c.timezone} · {n} salon{n === 1 ? '' : 's'}</Text></Text>
            {c.id && <Switch value={!!c.active} onValueChange={(v) => toggleCity(c, v)} trackColor={{ true: t.brand, false: t.line }} thumbColor="#FFFFFF" activeThumbColor="#FFFFFF" />}
          </View>
        );
      })}
      <View style={{ height: 1, backgroundColor: t.line, marginVertical: 4 }} />
      <Text style={{ color: t.text, fontWeight: '700' }}>Add a city</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={name} onChangeText={(v) => { setName(v); setFound(null); }} placeholder="City, e.g. Allen" placeholderTextColor={t.muted} style={[input, { flex: 1 }]} />
        <TextInput value={state} onChangeText={(v) => { setState(v); setFound(null); }} placeholder="TX" placeholderTextColor={t.muted} autoCapitalize="characters" maxLength={2} style={[input, { width: 64, textAlign: 'center' }]} />
      </View>
      <Text style={{ color: t.muted, fontSize: 13 }}>Time zone</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {TIMEZONES.map(([k, l]) => <Chip key={k} small label={l} on={tz === k} onPress={() => setTz(k)} />)}
      </View>
      {found ? (
        <>
          <Muted>Found: {found.label}</Muted>
          <Button label={busy ? 'Adding…' : `Add ${name.trim()}`} onPress={add} disabled={busy} />
          <Text onPress={() => setFound(null)} style={{ color: t.muted, textAlign: 'center' }}>Not the right place? Change the name</Text>
        </>
      ) : (
        <Button kind="secondary" label={busy ? 'Looking it up…' : 'Find on the map'} onPress={find} disabled={busy || !name.trim() || state.trim().length < 2} />
      )}
    </Card>
  );
}

// After the free months: who stayed and pays, and who didn't buy.
function SubscriptionStats({ salons }) {
  const t = useTheme();
  const now = Date.now();
  const st = salons.map((s) => ({ s, b: billingState(s, now) }));
  const trial = st.filter((x) => x.b.phase === 'trial');
  const withCard = trial.filter((x) => x.b.hasCard).length;
  const ended = st.filter((x) => x.s.trial_ends_at && new Date(x.s.trial_ends_at).getTime() <= now);
  const paying = ended.filter((x) => x.b.phase === 'active' || x.b.phase === 'past_due');
  const didntBuy = ended.filter((x) => x.b.phase === 'expired');
  const leftLater = st.filter((x) => x.b.phase === 'canceled');
  const behind = st.filter((x) => x.b.phase === 'past_due');
  const pct = ended.length ? Math.round((paying.length / ended.length) * 100) : null;
  const soon = trial.filter((x) => x.b.daysLeft <= 30).sort((a, b) => a.b.daysLeft - b.b.daysLeft);
  const Box = ({ n, l, c }) => (
    <View style={{ width: '31%', flexGrow: 1, backgroundColor: t.bg, borderRadius: 12, padding: 10 }}>
      <Text style={{ color: c || t.text, fontSize: 22, fontWeight: '800' }}>{n}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{l}</Text>
    </View>
  );
  return (
    <Card style={{ gap: 10 }}>
      <H2>After the free months</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Box n={trial.length} l={`In free months (${withCard} with card)`} />
        <Box n={paying.length} l="Stayed and pay" c={t.brand} />
        <Box n={didntBuy.length} l="Didn’t buy" />
        <Box n={leftLater.length} l="Paid, then left" />
        <Box n={behind.length} l="Behind on payment" />
        <Box n={pct == null ? '–' : `${pct}%`} l="Stayed after free months" c={t.brand} />
      </View>
      {soon.length > 0 && <Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>Free months ending soon</Text>}
      {soon.map(({ s, b }) => (
        <Text key={s.id} style={{ color: t.text }}>{s.name} <Text style={{ color: t.muted }}>· {b.daysLeft} day{b.daysLeft === 1 ? '' : 's'} left · {b.hasCard ? 'card saved ✓' : 'no card yet'}</Text></Text>
      ))}
      {didntBuy.length > 0 && <Muted style={{ fontSize: 13 }}>Didn’t buy: {didntBuy.map((x) => x.s.name).join(', ')}. They’re hidden from moms. A friendly call or one more free month often wins them back.</Muted>}
      {!salons.length && <Muted>No approved real salons yet.</Muted>}
    </Card>
  );
}

// Salons paying by Zelle: when each is due, and one tap to record a payment that arrived.
function ZellePayments({ salons, onChanged }) {
  const t = useTheme();
  if (!salons.length) return null;
  const fmt = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const dueOf = (s) => Math.max(s.paid_until ? new Date(s.paid_until).getTime() : 0, new Date(s.trial_ends_at).getTime());
  const rows = [...salons].sort((a, b) => dueOf(a) - dueOf(b));
  async function markPaid(s) {
    const yearly = s.billing === 'yearly';
    const ok = await confirmAsk('Payment arrived?', `Record $${priceAmount(s)} from ${s.name} (memo ${zelleMemo(s)}). They’ll be paid for one more ${yearly ? 'year' : 'month'}.`, 'Yes, it arrived');
    if (!ok) return;
    const from = new Date(Math.max(dueOf(s), Date.now() - 5 * 86400e3));
    if (yearly) from.setFullYear(from.getFullYear() + 1); else from.setMonth(from.getMonth() + 1);
    const { error } = await supabase.from('salons').update({ sub_status: 'active', paid_until: from.toISOString(), canceled_at: null }).eq('id', s.id);
    if (error) notify('Couldn’t save', error.message); else onChanged();
  }
  return (
    <Card style={{ gap: 8 }}>
      <H2>Zelle payments</H2>
      <Muted>Check your bank for Zelle payments with these memo codes, then tap “Arrived”. A salon that hasn’t paid 5 days after its date is hidden from moms.</Muted>
      {rows.map((s) => {
        const b = billingState(s);
        const late = b.phase === 'past_due' || b.phase === 'expired' || b.phase === 'canceled';
        return (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.line }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: '700' }}>{s.name} <Text style={{ color: t.brand }}>{zelleMemo(s)}</Text></Text>
              <Text style={{ color: late ? t.brand : t.muted, fontSize: 13 }}>${priceAmount(s)} {s.billing === 'yearly' ? 'yearly' : 'monthly'} · {late ? 'late since' : b.phase === 'trial' ? 'first due' : 'next due'} {fmt(dueOf(s))}</Text>
            </View>
            <Pressable onPress={() => markPaid(s)} style={({ pressed }) => ({ paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: t.brand, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Arrived</Text>
            </Pressable>
          </View>
        );
      })}
    </Card>
  );
}
