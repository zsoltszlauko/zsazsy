import { useCallback, useEffect, useMemo, useState } from 'react';
import ChatSheet from '../components/ChatSheet';
import { announceFreeTimes } from '../lib/push';
import { Modal, Pressable, RefreshControl, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { fmtRange, fmtTime, localDay, zonedTime } from '../lib/slots';
import { CATS, money, useTheme } from '../lib/theme';
import { DAYS } from '../lib/templates';
import { Button, Card, Chip, ChipRow, H1, H2, Muted, confirmAsk, notify } from '../components/ui';
import { cityByName, useCities } from '../lib/cities';
import { FREE_MONTHS, PRICES } from '../lib/pricing';
import SalonSignup from './SalonSignup';
import BrandBar from '../components/BrandBar';
import { SalonShareCard } from '../components/ShareCard';
import PushCard from '../components/PushCard';
import SalonCalendar from '../components/SalonCalendar';
import SalonBilling from '../components/SalonBilling';
import { billingState } from '../lib/billing';

const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const hhmm = (t) => String(t).slice(0, 5);

export default function SalonHome({ userId, onBack, salonId, backLabel = '‹ Back to free times' }) {
  const t = useTheme();
  const [salon, setSalon] = useState(undefined); // undefined = loading, null = none yet
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState('day');

  const loadSalon = useCallback(async () => {
    if (!userId) { setSalon(null); setIsAdmin(false); return; }
    const [{ data }, { data: me }] = await Promise.all([
      (salonId
        ? supabase.from('salons').select('*,salon_hours(weekday,opens,closes),services(id,name,duration_min,price_cents,active)').eq('id', salonId).limit(1)
        : supabase.from('salons').select('*,salon_hours(weekday,opens,closes),services(id,name,duration_min,price_cents,active)').eq('owner_id', userId).order('created_at').limit(1)),
      supabase.from('profiles').select('role').eq('id', userId).single(),
    ]);
    setSalon(data?.[0] ?? null);
    setIsAdmin(me?.role === 'admin');
  }, [userId, salonId]);

  useEffect(() => { loadSalon(); }, [loadSalon]);

  if (salon === undefined) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!salon) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <BrandBar onBack={onBack} backLabel={backLabel} />
        {isAdmin && <View style={{ paddingHorizontal: 20, paddingTop: 12 }}><Approvals /></View>}
        <SalonSignup userId={userId} onDone={loadSalon} />
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={loadSalon} tintColor={t.brand} />}>
      <Pressable onPress={onBack} hitSlop={10} style={{ alignSelf: 'flex-start' }}><Text style={{ color: t.brand, fontSize: 16, fontWeight: '600' }}>{backLabel}</Text></Pressable>
      {isAdmin && !salonId && <Approvals onChanged={loadSalon} />}
      {salonId && <Text style={{ color: t.gold, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>ADMIN · EDITING THIS SALON</Text>}
      <View style={{ gap: 4 }}>
        <H1>{salon.name}</H1>
        <Muted>{CATS.find((c) => c[0] === salon.category)?.[1]} · {salon.city} · {salon.chairs} chair{salon.chairs > 1 ? 's' : ''}</Muted>
        {!salon.approved && (
          <View style={{ alignSelf: 'flex-start', backgroundColor: t.pink, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6 }}>
            <Text style={{ color: t.pinkText, fontWeight: '700', fontSize: 13 }}>Hidden from clients · contact hello@zsazsy.com</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip small label="Day" on={tab === 'day'} onPress={() => setTab('day')} />
        <Chip small label="Prices" on={tab === 'prices'} onPress={() => setTab('prices')} />
        <Chip small label="Hours" on={tab === 'hours'} onPress={() => setTab('hours')} />
        <Chip small label="Calendar" on={tab === 'calendar'} onPress={() => setTab('calendar')} />
        <Chip small label="Details" on={tab === 'details'} onPress={() => setTab('details')} />
      </View>
      {tab === 'day' && <SalonBilling compact salon={salon} onChanged={loadSalon} />}
      {tab === 'day' && !salonId && <PushCard userId={userId} salon />}
      {tab === 'day' && <SalonShareCard salon={salon} />}
      {tab === 'day' && <DayView salon={salon} />}
      {tab === 'prices' && <PricesEditor salon={salon} onSaved={loadSalon} />}
      {tab === 'hours' && <HoursEditor salon={salon} onSaved={loadSalon} />}
      {tab === 'calendar' && <SalonCalendar salon={salon} />}
      {tab === 'details' && <SalonBilling salon={salon} onChanged={loadSalon} />}
      {tab === 'details' && <DetailsEditor salon={salon} isAdmin={isAdmin} onSaved={loadSalon} onDeleted={onBack} />}
    </ScrollView>
  );
}

// ---------- The salon's day: bookings and free chairs every 30 minutes ----------
function DayView({ salon }) {
  const t = useTheme();
  const [day, setDay] = useState(0);
  const [bookings, setBookings] = useState([]);
  const [openings, setOpenings] = useState([]);
  const [postFrom, setPostFrom] = useState(null); // minutes after midnight, or null when the sheet is closed
  const [chat, setChat] = useState(null); // the booking whose chat is open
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
      const opening = openings.find((o) => new Date(o.starts_at) <= start && new Date(o.ends_at) > start);
      out.push({ m, start, starting, free: Math.max(0, salon.chairs - busy), fitsShortest, opening, past: start.getTime() < Date.now() + 15 * 60000 });
    }
    return out;
  }, [hours, bookings, openings, d.y, d.m, d.d, tz, minDur, salon.chairs]);

  async function post(fromMin, toMin, discount, note) {
    const a = zonedTime(d.y, d.m, d.d, Math.floor(fromMin / 60), fromMin % 60, tz);
    const b = zonedTime(d.y, d.m, d.d, Math.floor(toMin / 60), toMin % 60, tz);
    const { error } = await supabase.from('openings').insert({
      salon_id: salon.id, starts_at: a.toISOString(), ends_at: b.toISOString(), kind: 'opening', discount_pct: discount, note: note?.trim() || null,
    });
    if (error) { notify('Couldn’t post', error.message); return false; }
    load();
    announceFreeTimes(salon.id);
    notify('Posted, dahling', 'Moms nearby can book it right now.');
    return true;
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
      {hours && (
        <Button label="＋ Post free time" onPress={() => {
          const now = localNowMin(tz, day);
          const first = Math.max(toMin(hours.opens), Math.ceil((now + 15) / 15) * 15);
          setPostFrom(Math.min(first, toMin(hours.closes) - 15));
        }} />
      )}
      {openings.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Text style={{ color: t.text, fontWeight: '700' }}>Offered to clients {day ? 'tomorrow' : 'today'}</Text>
          {openings.slice().sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)).map((o) => (
            <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.pink, borderRadius: 12, padding: 10 }}>
              <Text style={{ flex: 1, color: t.pinkText, fontWeight: '700' }}>
                {fmtRange(o.starts_at, o.ends_at, tz)}{o.discount_pct ? ` · ${o.discount_pct}% off` : ''}{o.kind === 'cancellation' ? ' · from a cancellation' : ''}{o.note ? ` · “${o.note}”` : ''}
              </Text>
              <Pressable onPress={() => remove(o)} hitSlop={8}><Text style={{ color: t.pinkText, textDecorationLine: 'underline' }}>Remove</Text></Pressable>
            </View>
          ))}
        </Card>
      )}
      {rows.map((r) => (
        <View key={r.start.getTime()} style={{ flexDirection: 'row', gap: 12, opacity: r.past ? 0.45 : 1 }}>
          <Text style={{ width: 70, color: t.muted, fontSize: 14, paddingTop: 12 }}>{fmtTime(r.start, tz)}</Text>
          <View style={{ flex: 1, gap: 6, borderTopWidth: 1, borderColor: t.line, paddingTop: 8, paddingBottom: 4 }}>
            {r.starting.map((b) => (
              <View key={b.id} style={{ backgroundColor: t.card, borderRadius: 12, borderWidth: 1, borderColor: b.from_freed ? t.pink : t.line, padding: 10 }}>
                <Text style={{ color: t.text, fontWeight: '700' }}>{b.profiles?.name || 'Client'} · {b.services?.name}</Text>
                <Text style={{ color: t.muted, fontSize: 13 }}>until {fmtTime(b.ends_at, tz)} · {money(b.price_cents)}{b.from_freed ? ' · from a freed slot' : ''}</Text>
                <Pressable onPress={() => setChat(b)} hitSlop={6} style={{ marginTop: 6, alignSelf: 'flex-start' }}>
                  <Text style={{ color: t.brand, fontWeight: '700', fontSize: 14 }}>💬 Message {b.profiles?.name?.split(' ')[0] || 'client'}</Text>
                </Pressable>
              </View>
            ))}
            {r.opening ? (
              <Text style={{ color: t.brand, fontSize: 13, fontWeight: '600' }}>Offered to clients{r.opening.discount_pct ? ` · ${r.opening.discount_pct}% off` : ''}</Text>
            ) : r.free > 0 && r.fitsShortest && !r.past ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ color: t.muted, fontSize: 13 }}>{r.free} free</Text>
                <Pressable onPress={() => setPostFrom(r.m)} hitSlop={6}>
                  <Text style={{ color: t.brand, fontWeight: '700', fontSize: 13 }}>Offer from here</Text>
                </Pressable>
              </View>
            ) : !r.starting.length ? (
              <Text style={{ color: t.muted, fontSize: 13 }}>{r.free > 0 ? '' : 'Full'}</Text>
            ) : null}
          </View>
        </View>
      ))}
      {chat && <ChatSheet bookingId={chat.id} title={chat.profiles?.name || 'Client'} subtitle={`${chat.services?.name || ''} · ${fmtTime(chat.starts_at, tz)}`} me={salon.owner_id} onClose={() => setChat(null)} />}
      {postFrom != null && hours && (
        <PostSheet tz={tz} dayLabel={day ? 'Tomorrow' : 'Today'} from0={postFrom} opens={toMin(hours.opens)} closes={toMin(hours.closes)}
          nowMin={localNowMin(tz, day)} minDur={minDur} onClose={() => setPostFrom(null)}
          onPost={async (a, b, pct) => { if (await post(a, b, pct)) setPostFrom(null); }} />
      )}
    </View>
  );
}

// Minutes after midnight in the salon's time zone; for tomorrow, -1 (nothing is in the past yet).
function localNowMin(tz, day) {
  if (day) return -1;
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const get = (k) => +p.find((x) => x.type === k).value;
  return (get('hour') % 24) * 60 + get('minute');
}

const label12 = (m) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };

// The salon picks exactly when it's free: from and to, in 15-minute steps, plus an optional discount.
function PostSheet({ tz, dayLabel, from0, opens, closes, nowMin, minDur, onClose, onPost }) {
  const t = useTheme();
  const [from, setFrom] = useState(from0);
  const [to, setTo] = useState(Math.min(closes, from0 + Math.max(60, Math.ceil(minDur / 15) * 15)));
  const [pct, setPct] = useState(0);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const earliest = Math.max(opens, nowMin >= 0 ? Math.ceil((nowMin + 15) / 15) * 15 : opens);
  const okLen = to - from >= minDur;


  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg, padding: 20, gap: 18 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H2>Offer free time · {dayLabel}</H2>
          <Pressable onPress={onClose} hitSlop={12}><Text style={{ color: t.text, fontSize: 20 }}>✕</Text></Pressable>
        </View>
        <Muted>Clients can book any of your services that fits inside this time. Whatever is left stays on offer.</Muted>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stepper label="From" value={from} min={earliest} max={closes - 15} onChange={(v) => { setFrom(v); if (to <= v) setTo(Math.min(closes, v + 15)); }} />
          <Stepper label="To" value={to} min={from + 15} max={closes} onChange={setTo} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.text, fontWeight: '600' }}>Discount</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[0, 10, 20, 30].map((p) => <Chip key={p} small label={p ? `${p}% off` : 'Full price'} on={pct === p} onPress={() => setPct(p)} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.text, fontWeight: '600' }}>Note for clients <Text style={{ color: t.muted, fontWeight: '400' }}>(optional)</Text></Text>
          <TextInput value={note} onChangeText={setNote} maxLength={200} placeholder="e.g. Wash & blow-dry only · Gel polish only" placeholderTextColor={t.muted}
            style={{ height: 46, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.text, paddingHorizontal: 12, fontSize: 15 }} />
        </View>
        {!okLen && <Text style={{ color: t.brand }}>Make it at least {minDur} minutes so your shortest service fits.</Text>}
        <View style={{ flex: 1 }} />
        <Muted style={{ textAlign: 'center' }}>Clients will see: free {label12(from)} – {label12(to)}{pct ? ` · ${pct}% off` : ''}{note.trim() ? ` · “${note.trim()}”` : ''}</Muted>
        <Button label={saving ? 'Posting…' : 'Offer to clients'} disabled={saving || !okLen}
          onPress={async () => { setSaving(true); await onPost(from, to, pct, note); setSaving(false); }} />
      </View>
    </Modal>
  );
}

function Stepper({ label, value, onChange, min, max }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 8, backgroundColor: t.card, borderRadius: 16, borderWidth: 1, borderColor: t.line, padding: 14 }}>
      <Text style={{ color: t.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 26, fontWeight: '700' }}>{label12(value)}</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable onPress={() => onChange(Math.max(min, value - 15))} disabled={value <= min} style={stepBtn(t, value <= min)}><Text style={{ color: t.text, fontSize: 20 }}>−</Text></Pressable>
        <Pressable onPress={() => onChange(Math.min(max, value + 15))} disabled={value >= max} style={stepBtn(t, value >= max)}><Text style={{ color: t.text, fontSize: 20 }}>+</Text></Pressable>
      </View>
    </View>
  );
}

const stepBtn = (t, off) => ({ width: 48, height: 40, borderRadius: 12, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1, backgroundColor: t.bg });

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
    notify('Saved, dahling', 'Your prices are live.');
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
export function Approvals({ onChanged }) {
  const t = useTheme();
  const [pending, setPending] = useState([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from('salons').select('id,name,category,city,address,created_at,owner:profiles(is_test)').eq('approved', false).order('created_at');
    setPending((data || []).filter((x) => !x.owner?.is_test));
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

// ---------- Salon details: name, type, city, address, chairs. Admin also shows/hides and removes. ----------
function DetailsEditor({ salon, isAdmin, onSaved, onDeleted }) {
  const t = useTheme();
  const cityList = useCities();
  const [f, setF] = useState({ name: salon.name, category: salon.category, city: salon.city, address: salon.address || '', note: salon.note || '', chairs: salon.chairs, approved: salon.approved, billing: salon.billing || 'monthly' });
  const [saving, setSaving] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const input = { height: 44, borderRadius: 10, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 12, fontSize: 15 };

  async function save() {
    if (!f.name.trim()) { notify('Name missing', 'Give the salon a name.'); return; }
    setSaving(true);
    const data = { name: f.name.trim(), category: f.category, city: f.city, address: f.address.trim(), note: f.note.trim() || null, chairs: f.chairs, billing: f.billing };
    if (f.city !== salon.city) { const c = cityByName(cityList, f.city); if (c) { data.lat = c.lat + (Math.random() - 0.5) * 0.03; data.lng = c.lng + (Math.random() - 0.5) * 0.03; data.timezone = c.timezone; } }
    if (isAdmin) data.approved = f.approved;
    const { error } = await supabase.from('salons').update(data).eq('id', salon.id);
    setSaving(false);
    if (error) { notify('Couldn’t save', error.message); return; }
    if (data.address !== (salon.address || '') || f.city !== salon.city) await supabase.functions.invoke('geocode', { body: { salon_id: salon.id } }).catch(() => {}); // move the map pin
    notify('Saved', 'Salon details are updated.');
    onSaved();
  }

  async function remove() {
    const ok = await confirmAsk('Delete this salon?', `${salon.name} and all its prices, hours, free times and bookings will be deleted. This can’t be undone.`, 'Delete');
    if (!ok) return;
    const { error } = await supabase.from('salons').delete().eq('id', salon.id);
    if (error) { notify('Couldn’t delete', error.message); return; }
    notify('Deleted', `${salon.name} is gone.`);
    onDeleted?.();
  }

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 10 }}>
        <Muted>Salon name</Muted>
        <TextInput value={f.name} onChangeText={(v) => set({ name: v })} style={input} />
        <Muted>Type</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATS.filter(([k]) => k !== 'all').map(([k, label]) => <Chip key={k} small label={label} on={f.category === k} onPress={() => set({ category: k })} />)}
        </View>
        <Muted>City</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {cityList.map((x) => x.name).map((c) => <Chip key={c} small label={c} on={f.city === c} onPress={() => set({ city: c })} />)}
        </View>
        <Muted>Address</Muted>
        <TextInput value={f.address} onChangeText={(v) => set({ address: v })} style={input} />
        <Muted>Note for clients <Text style={{ fontSize: 13 }}>(shown when they book)</Text></Muted>
        <TextInput value={f.note} onChangeText={(v) => set({ note: v })} maxLength={300} multiline placeholder="e.g. I only use vegan, cruelty-free products · Please arrive with clean, dry hair" placeholderTextColor={t.muted}
          style={[input, { height: 84, paddingTop: 10, textAlignVertical: 'top' }]} />
        <Text style={{ color: t.muted, fontSize: 12, alignSelf: 'flex-end' }}>{f.note.length}/300</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ flex: 1, color: t.text }}>Chairs working at the same time</Text>
          <Pressable onPress={() => set({ chairs: Math.max(1, f.chairs - 1) })} style={stepBtn(t, f.chairs <= 1)}><Text style={{ color: t.text, fontSize: 20 }}>−</Text></Pressable>
          <Text style={{ color: t.text, fontSize: 20, fontWeight: '700', minWidth: 24, textAlign: 'center' }}>{f.chairs}</Text>
          <Pressable onPress={() => set({ chairs: Math.min(20, f.chairs + 1) })} style={stepBtn(t, f.chairs >= 20)}><Text style={{ color: t.text, fontSize: 20 }}>+</Text></Pressable>
        </View>
      </Card>
      <Card style={{ gap: 8 }}>
        <Muted>After the {FREE_MONTHS} free months, pay</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip small label="Monthly" on={f.billing === 'monthly'} onPress={() => set({ billing: 'monthly' })} />
          <Chip small label="Yearly · 2 months free" on={f.billing === 'yearly'} onPress={() => set({ billing: 'yearly' })} />
        </View>
        <Muted style={{ fontSize: 13 }}>Founding salons: ${PRICES.founding.monthly}/month or ${PRICES.founding.yearly}/year. Others: ${PRICES.regular.monthly}/month or ${PRICES.regular.yearly}/year. Plus tax.</Muted>
      </Card>
      {isAdmin && (
        <Card style={{ gap: 10, borderColor: t.gold }}>
          <Text style={{ color: t.gold, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>ADMIN</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, color: t.text }}>Visible to clients (approved)</Text>
            <Switch value={!!f.approved} onValueChange={(v) => set({ approved: v })} trackColor={{ true: t.brand, false: t.line }} thumbColor="#FFFFFF" activeThumbColor="#FFFFFF" />
          </View>
          <AdminBilling salon={salon} onSaved={onSaved} />
        </Card>
      )}
      <Button label={saving ? 'Saving…' : 'Save details'} onPress={save} disabled={saving} />
      {isAdmin && (
        <Pressable onPress={remove} style={{ alignSelf: 'center', padding: 10 }}>
          <Text style={{ color: '#C0392B', fontWeight: '700' }}>Delete salon</Text>
        </Pressable>
      )}
    </View>
  );
}

// Admin only: see and set the salon's payment status by hand (e.g. someone paying by Zelle), or give more free time.
function AdminBilling({ salon, onSaved }) {
  const t = useTheme();
  const b = billingState(salon);
  const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '–');
  async function patch(p, msg) {
    const { error } = await supabase.from('salons').update(p).eq('id', salon.id);
    if (error) notify('Couldn’t change', error.message); else { notify('Saved', msg); onSaved(); }
  }
  return (
    <View style={{ gap: 8, marginTop: 6 }}>
      <Muted>{salon.is_founding ? 'Founding salon' : 'Regular price'} · free until {fmt(salon.trial_ends_at)} · status: {b.phase}{salon.stripe_subscription_id ? ' · pays by card (Stripe)' : ''}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {[['trial', 'Free months'], ['active', 'Paying'], ['past_due', 'Behind'], ['canceled', 'Canceled']].map(([k, l]) => (
          <Chip key={k} small label={l} on={salon.sub_status === k} onPress={() => k !== salon.sub_status && patch({ sub_status: k, ...(k === 'canceled' ? { canceled_at: new Date().toISOString() } : {}) }, `Status set to “${l}”.`)} />
        ))}
      </View>
      <Pressable onPress={() => { const base = Math.max(Date.now(), new Date(salon.trial_ends_at || Date.now()).getTime()); const d = new Date(base); d.setMonth(d.getMonth() + 1); patch({ trial_ends_at: d.toISOString() }, `Free until ${fmt(d)}.`); }}>
        <Text style={{ color: t.brand, fontWeight: '700' }}>＋ Give one more free month</Text>
      </Pressable>
      {salon.stripe_subscription_id && <Muted style={{ fontSize: 12 }}>Card payments update this by themselves. Change it by hand only for salons paying another way.</Muted>}
    </View>
  );
}
