import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { fmtTime, localDay, zonedTime } from '../lib/slots';
import { CATS, money, useTheme } from '../lib/theme';
import { DAYS } from '../lib/templates';
import { Button, Card, Chip, ChipRow, H1, H2, Muted, notify } from '../components/ui';
import SalonSignup from './SalonSignup';

const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const hhmm = (t) => String(t).slice(0, 5);

export default function SalonHome({ userId }) {
  const t = useTheme();
  const [salon, setSalon] = useState(undefined); // undefined = loading, null = none yet
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState('day');

  const loadSalon = useCallback(async () => {
    const [{ data }, { data: me }] = await Promise.all([
      supabase.from('salons').select('*,salon_hours(weekday,opens,closes),services(id,name,duration_min,price_cents,active)').eq('owner_id', userId).order('created_at').limit(1),
      supabase.from('profiles').select('role').eq('id', userId).single(),
    ]);
    setSalon(data?.[0] ?? null);
    setIsAdmin(me?.role === 'admin');
  }, [userId]);

  useEffect(() => { loadSalon(); }, [loadSalon]);

  if (salon === undefined) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!salon) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        {isAdmin && <View style={{ padding: 20, paddingBottom: 0 }}><Approvals /></View>}
        <SalonSignup userId={userId} onDone={loadSalon} />
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={loadSalon} tintColor={t.brand} />}>
      {isAdmin && <Approvals onChanged={loadSalon} />}
      <View style={{ gap: 4 }}>
        <H1>{salon.name}</H1>
        <Muted>{CATS.find((c) => c[0] === salon.category)?.[1]} · {salon.city} · {salon.chairs} chair{salon.chairs > 1 ? 's' : ''}</Muted>
        {!salon.approved && (
          <View style={{ alignSelf: 'flex-start', backgroundColor: t.pink, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6 }}>
            <Text style={{ color: t.pinkText, fontWeight: '700', fontSize: 13 }}>Waiting for approval · clients can’t see you yet</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="My day" on={tab === 'day'} onPress={() => setTab('day')} />
        <Chip label="Prices" on={tab === 'prices'} onPress={() => setTab('prices')} />
        <Chip label="Hours" on={tab === 'hours'} onPress={() => setTab('hours')} />
      </View>
      {tab === 'day' && <DayView salon={salon} />}
      {tab === 'prices' && <PricesEditor salon={salon} onSaved={loadSalon} />}
      {tab === 'hours' && <HoursEditor salon={salon} onSaved={loadSalon} />}
    </ScrollView>
  );
}

// ---------- The salon's day: bookings and free chairs every 30 minutes ----------
function DayView({ salon }) {
  const t = useTheme();
  const [day, setDay] = useState(0);
  const [bookings, setBookings] = useState([]);
  const [openings, setOpenings] = useState([]);
  const tz = salon.timezone;
  const d = localDay(day, tz);
  const hours = salon.salon_hours.find((h) => h.weekday === d.wd);
  const minDur = Math.min(...salon.services.filter((s) => s.active).map((s) => s.duration_min));

  const load = useCallback(async () => {
    const from = zonedTime(d.y, d.m, d.d, 0, 0, tz), to = zonedTime(d.y, d.m, d.d + 1, 0, 0, tz);
    const [b, o] = await Promise.all([
      supabase.from('bookings').select('id,starts_at,ends_at,status,price_cents,from_freed,services(name),profiles(name)')
        .eq('salon_id', salon.id).eq('status', 'booked').gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()).order('starts_at'),
      supabase.from('openings').select('*').eq('salon_id', salon.id).gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()),
    ]);
    if (!b.error) setBookings(b.data);
    if (!o.error) setOpenings(o.data);
  }, [salon.id, d.y, d.m, d.d, tz]);

  useEffect(() => {
    load();
    const ch = supabase.channel('salon-' + salon.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `salon_id=eq.${salon.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'openings', filter: `salon_id=eq.${salon.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [load, salon.id]);

  const rows = useMemo(() => {
    if (!hours) return [];
    const out = [];
    for (let m = toMin(hours.opens); m < toMin(hours.closes); m += 30) {
      const start = zonedTime(d.y, d.m, d.d, Math.floor(m / 60), m % 60, tz);
      const end = start.getTime() + 30 * 60000;
      const starting = bookings.filter((b) => new Date(b.starts_at).getTime() === start.getTime());
      const busy = bookings.filter((b) => new Date(b.starts_at) < end && new Date(b.ends_at) > start).length;
      const fitsShortest = m + minDur <= toMin(hours.closes);
      const opening = openings.find((o) => new Date(o.starts_at).getTime() === start.getTime());
      out.push({ start, starting, free: Math.max(0, salon.chairs - busy), fitsShortest, opening, past: start.getTime() < Date.now() + 15 * 60000 });
    }
    return out;
  }, [hours, bookings, openings, d.y, d.m, d.d, tz, minDur, salon.chairs]);

  async function post(start, discount) {
    const { error } = await supabase.from('openings').insert({
      salon_id: salon.id, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minDur * 60000).toISOString(),
      kind: 'opening', discount_pct: discount,
    });
    if (error) notify('Couldn’t post', error.message);
    load();
  }
  async function remove(o) {
    const { error } = await supabase.from('openings').delete().eq('id', o.id);
    if (error) notify('Couldn’t remove', error.message);
    load();
  }

  const revenue = bookings.reduce((a, b) => a + b.price_cents, 0);
  const freedCount = bookings.filter((b) => b.from_freed).length;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip small label="Today" on={day === 0} onPress={() => setDay(0)} />
        <Chip small label="Tomorrow" on={day === 1} onPress={() => setDay(1)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat label="Booked" value={String(bookings.length)} />
        <Stat label="Expected" value={money(revenue)} />
        <Stat label="From freed slots" value={String(freedCount)} />
      </View>
      {!hours && <Card><Muted>Closed {day ? 'tomorrow' : 'today'}. Change your hours in the Hours tab.</Muted></Card>}
      {rows.map((r) => (
        <View key={r.start.getTime()} style={{ flexDirection: 'row', gap: 12, opacity: r.past ? 0.45 : 1 }}>
          <Text style={{ width: 70, color: t.muted, fontSize: 14, paddingTop: 12 }}>{fmtTime(r.start, tz)}</Text>
          <View style={{ flex: 1, gap: 6, borderTopWidth: 1, borderColor: t.line, paddingTop: 8, paddingBottom: 4 }}>
            {r.starting.map((b) => (
              <View key={b.id} style={{ backgroundColor: t.card, borderRadius: 12, borderWidth: 1, borderColor: b.from_freed ? t.pink : t.line, padding: 10 }}>
                <Text style={{ color: t.text, fontWeight: '700' }}>{b.profiles?.name || 'Client'} · {b.services?.name}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>until {fmtTime(b.ends_at, tz)} · {money(b.price_cents)}{b.from_freed ? ' · from a freed slot' : ''}</Text>
              </View>
            ))}
            {r.opening ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.pink, borderRadius: 12, padding: 10 }}>
                <Text style={{ flex: 1, color: t.pinkText, fontWeight: '700' }}>
                  {r.opening.kind === 'cancellation' ? 'Freed up by a cancellation' : 'Posted to clients'}{r.opening.discount_pct ? ` · ${r.opening.discount_pct}% off` : ''}
                </Text>
                {r.opening.kind === 'opening' && !r.past && (
                  <Pressable onPress={() => remove(r.opening)} hitSlop={8}><Text style={{ color: t.pinkText, textDecorationLine: 'underline' }}>Remove</Text></Pressable>
                )}
              </View>
            ) : r.free > 0 && r.fitsShortest && !r.past ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ color: t.muted, fontSize: 13 }}>{r.free} free</Text>
                <Pressable onPress={() => post(r.start, 0)} style={{ borderWidth: 1, borderColor: t.brand, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <Text style={{ color: t.brand, fontWeight: '700', fontSize: 13 }}>Post opening</Text>
                </Pressable>
                <Pressable onPress={() => post(r.start, 20)} style={{ backgroundColor: t.brand, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Post at 20% off</Text>
                </Pressable>
              </View>
            ) : !r.starting.length ? (
              <Text style={{ color: t.muted, fontSize: 13 }}>{r.free > 0 ? '' : 'Full'}</Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function Stat({ label, value }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.card, borderRadius: 14, borderWidth: 1, borderColor: t.line, padding: 12 }}>
      <Text style={{ color: t.text, fontSize: 20, fontWeight: '700' }}>{value}</Text>
      <Text style={{ color: t.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

// ---------- Services and prices ----------
function PricesEditor({ salon, onSaved }) {
  const t = useTheme();
  const [rows, setRows] = useState(() => salon.services.map((s) => ({ ...s, price: String(s.price_cents / 100), min: String(s.duration_min) })));
  const [saving, setSaving] = useState(false);
  const set = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const input = { height: 42, borderRadius: 10, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 10, fontSize: 15 };

  async function save() {
    setSaving(true);
    for (const r of rows) {
      const price_cents = Math.round(parseFloat(r.price) * 100), duration_min = parseInt(r.min, 10);
      if (!r.name.trim() || !(price_cents >= 0) || !(duration_min >= 5)) continue;
      const data = { name: r.name.trim(), price_cents, duration_min, active: r.active };
      const { error } = r.id
        ? await supabase.from('services').update(data).eq('id', r.id)
        : await supabase.from('services').insert({ ...data, salon_id: salon.id });
      if (error) { setSaving(false); notify('Couldn’t save', error.message); return; }
    }
    setSaving(false);
    notify('Saved', 'Your prices are live.');
    onSaved();
  }

  return (
    <View style={{ gap: 10 }}>
      <Muted>Prices clients see. Switch a service off to hide it.</Muted>
      {rows.map((r, i) => (
        <Card key={r.id || 'new' + i} style={{ gap: 8, opacity: r.active ? 1 : 0.55 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TextInput value={r.name} onChangeText={(v) => set(i, { name: v })} placeholder="Service name" placeholderTextColor={t.muted} style={[input, { flex: 1 }]} />
            <Switch value={r.active} onValueChange={(v) => set(i, { active: v })} trackColor={{ true: t.brand, false: t.line }} thumbColor="#FFFFFF" activeThumbColor="#FFFFFF" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: t.muted }}>$</Text>
            <TextInput value={r.price} onChangeText={(v) => set(i, { price: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" style={[input, { width: 90 }]} />
            <TextInput value={r.min} onChangeText={(v) => set(i, { min: v.replace(/[^0-9]/g, '') })} keyboardType="number-pad" style={[input, { width: 70 }]} />
            <Text style={{ color: t.muted }}>min</Text>
          </View>
        </Card>
      ))}
      <Pressable onPress={() => setRows((r) => [...r, { name: '', price: '', min: '30', active: true }])}>
        <Text style={{ color: t.brand, fontWeight: '700' }}>+ Add a service</Text>
      </Pressable>
      <Button label={saving ? 'Saving…' : 'Save prices'} onPress={save} disabled={saving} />
    </View>
  );
}

// ---------- Opening hours ----------
function HoursEditor({ salon, onSaved }) {
  const t = useTheme();
  const [days, setDays] = useState(() => DAYS.map((_, wd) => {
    const h = salon.salon_hours.find((x) => x.weekday === wd);
    return { wd, open: !!h, opens: h ? hhmm(h.opens) : '09:00', closes: h ? hhmm(h.closes) : '19:00' };
  }));
  const [saving, setSaving] = useState(false);
  const set = (wd, patch) => setDays((ds) => ds.map((x) => (x.wd === wd ? { ...x, ...patch } : x)));
  const ok = (s) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);
  const input = { height: 42, width: 74, borderRadius: 10, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 10, fontSize: 15, textAlign: 'center' };

  async function save() {
    const open = days.filter((x) => x.open);
    const bad = open.find((x) => !ok(x.opens) || !ok(x.closes) || toMin(x.closes) <= toMin(x.opens));
    if (bad) { notify('Check the times', `${DAYS[bad.wd]}: use 24-hour times like 09:00 and 19:00, closing after opening.`); return; }
    setSaving(true);
    const del = await supabase.from('salon_hours').delete().eq('salon_id', salon.id);
    const ins = open.length ? await supabase.from('salon_hours').insert(open.map((x) => ({ salon_id: salon.id, weekday: x.wd, opens: x.opens, closes: x.closes }))) : { error: null };
    setSaving(false);
    if (del.error || ins.error) { notify('Couldn’t save', (del.error || ins.error).message); return; }
    notify('Saved', 'Your hours are updated.');
    onSaved();
  }

  return (
    <View style={{ gap: 10 }}>
      <Muted>24-hour times, Texas time.</Muted>
      {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
        const x = days[wd];
        return (
          <View key={wd} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ width: 44, color: t.text, fontWeight: '700' }}>{DAYS[wd]}</Text>
            <Switch value={x.open} onValueChange={(v) => set(wd, { open: v })} trackColor={{ true: t.brand, false: t.line }} thumbColor="#FFFFFF" activeThumbColor="#FFFFFF" />
            {x.open ? (
              <>
                <TextInput value={x.opens} onChangeText={(v) => set(wd, { opens: v })} style={input} />
                <Text style={{ color: t.muted }}>–</Text>
                <TextInput value={x.closes} onChangeText={(v) => set(wd, { closes: v })} style={input} />
              </>
            ) : <Text style={{ color: t.muted }}>Closed</Text>}
          </View>
        );
      })}
      <Button label={saving ? 'Saving…' : 'Save hours'} onPress={save} disabled={saving} />
    </View>
  );
}

// ---------- For you (admin): approve new salons ----------
function Approvals({ onChanged }) {
  const t = useTheme();
  const [pending, setPending] = useState([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from('salons').select('id,name,category,city,address,created_at').eq('approved', false).order('created_at');
    setPending(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!pending.length) return null;

  async function approve(id) {
    const { error } = await supabase.from('salons').update({ approved: true }).eq('id', id);
    if (error) notify('Couldn’t approve', error.message);
    load(); onChanged?.();
  }

  return (
    <Card style={{ gap: 10, borderColor: t.gold }}>
      <Text style={{ color: t.gold, fontWeight: '800', fontSize: 13, letterSpacing: 1 }}>ADMIN · NEW SALONS TO APPROVE</Text>
      {pending.map((s) => (
        <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>{s.name}</Text>
            <Muted>{CATS.find((c) => c[0] === s.category)?.[1]} · {s.address}</Muted>
          </View>
          <Pressable onPress={() => approve(s.id)} style={{ backgroundColor: t.brand, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Approve</Text>
          </Pressable>
        </View>
      ))}
    </Card>
  );
}
