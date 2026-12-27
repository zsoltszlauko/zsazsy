import { useEffect, useMemo, useState } from 'react';
import { alertSalon } from '../lib/push';
import { ReviewList } from './Reviews';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { fits, fmtDay, fmtRange, fmtTime, freeSlots, windowStarts } from '../lib/slots';
import { money, useTheme } from '../lib/theme';
import { Button, Muted } from './ui';
import AddToCalendar from './AddToCalendar';
import { NameFields, signInGuest } from './NameFields';

// Booking in two taps: choose a service (and a time, if none was chosen), then confirm.
export default function BookSheet({ salon, start, opening, busy, userId, onClose, onBooked }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [time, setTime] = useState(start);
  const [svc, setSvc] = useState(null);
  const [state, setState] = useState('pick'); // pick | saving | done
  const [booked, setBooked] = useState(null);
  const [err, setErr] = useState(null);
  const [name, setName] = useState('');
  const [source, setSource] = useState(null);

  useEffect(() => { setTime(start); setSvc(null); setState('pick'); setErr(null); }, [salon, start]);

  // Booking into a salon's free window: choose the service first, then a start time inside the window.
  const windowMode = !!opening && !start;
  const times = useMemo(() => {
    if (!salon || start) return [];
    if (windowMode) return svc ? windowStarts(salon, opening, svc.duration_min, busy) : [];
    return [0, 1].flatMap((d) => freeSlots(salon, d, busy));
  }, [salon, start, busy, windowMode, opening, svc]);
  if (!salon) return null;
  const tz = salon.timezone;
  // The window's discount applies when the whole service fits inside the window.
  const inWindow = (v, at) => !!opening && !!at && at >= new Date(opening.starts_at) && at.getTime() + v.duration_min * 60000 <= new Date(opening.ends_at).getTime();
  const pctFor = (v, at) => (inWindow(v, at ?? (windowMode ? new Date(opening.starts_at) : null)) ? opening.discount_pct || 0 : 0);
  const priceFor = (v, at) => Math.round(v.price_cents * (100 - pctFor(v, at)) / 100);
  const discount = opening?.discount_pct || 0;

  async function book() {
    setState('saving'); setErr(null);
    let uid = userId;
    if (!uid) {
      try { uid = await signInGuest(name, source); } catch (e) { setState('pick'); setErr(e.message); return; }
    }
    const { data: made, error } = await supabase.from('bookings').insert({
      salon_id: salon.id, service_id: svc.id, client_id: uid,
      starts_at: time.toISOString(), ends_at: time.toISOString(), price_cents: 0,
      from_freed: !!opening,
    }).select('id,starts_at,ends_at').single();
    if (error) { setState('pick'); setErr(error.message); return; }
    setBooked(made);
    alertSalon(made.id);
    setState('done');
    onBooked?.();
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 20, paddingBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.muted, fontSize: 15 }}>{salon.name} · {salon.city}</Text>
            <Text style={{ color: t.text, fontSize: 28, fontWeight: '700', marginTop: 2 }}>
              {time ? `${fmtDay(time, tz)}, ${fmtTime(time, tz)}` : windowMode ? `${fmtDay(opening.starts_at, tz)}, ${fmtRange(opening.starts_at, opening.ends_at, tz)}` : 'Pick a time'}
            </Text>
            {opening && <Text style={{ color: t.brand, fontWeight: '700', marginTop: 4 }}>{opening.kind === 'opening' ? 'Free time from the salon' : 'Just freed up'}{discount ? ` · ${discount}% off` : ''}</Text>}
            {(!!opening?.note || !!salon.note) && (
              <View style={{ marginTop: 10, borderLeftWidth: 3, borderLeftColor: t.gold, backgroundColor: t.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, gap: 4 }}>
                <Text style={{ color: t.gold, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>NOTE FROM THE SALON</Text>
                {!!opening?.note && <Text style={{ color: t.text, fontSize: 15, fontWeight: '600' }}>{opening.note}</Text>}
                {!!salon.note && <Text style={{ color: t.text, fontSize: 14 }}>{salon.note}</Text>}
              </View>
            )}
          </View>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: t.text, fontSize: 18 }}>✕</Text>
          </Pressable>
        </View>

        {state === 'done' ? (
          <View style={{ padding: 24, gap: 14, flex: 1, justifyContent: 'center' }}>
            <Text style={{ fontFamily: 'Georgia', letterSpacing: -0.5, fontSize: 44, color: t.gold, fontWeight: '700', textAlign: 'center' }}>It’s a date, dahling.</Text>
            <Muted style={{ textAlign: 'center', fontSize: 16 }}>{svc.name} at {salon.name}, {fmtDay(time, tz)} at {fmtTime(time, tz)}. You’ll find it under My bookings.</Muted>
            {booked && <Muted style={{ textAlign: 'center' }}>Add it to your calendar:</Muted>}
            {booked && <AddToCalendar booking={{ id: booked.id, start: booked.starts_at, end: booked.ends_at, service: svc.name, salon: salon.name, address: salon.address, city: salon.city }} />}
            <Button label="Done" onPress={onClose} />
          </View>
        ) : (
          <>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
              {windowMode ? (
                <>
                  <Text style={{ color: t.muted, fontSize: 14 }}>1 · Pick a service</Text>
                  {salon.services.map((v) => {
                    const ok = windowStarts(salon, opening, v.duration_min, busy).length > 0;
                    const on = svc?.id === v.id;
                    return (
                      <ServiceRow key={v.id} v={v} on={on} ok={ok} note={ok ? null : 'too long for this window'}
                        price={priceFor(v)} full={pctFor(v) ? v.price_cents : null}
                        onPress={() => { setSvc(v); setTime(null); }} t={t} />
                    );
                  })}
                  {svc && (
                    <>
                      <Text style={{ color: t.muted, fontSize: 14, marginTop: 10 }}>2 · Pick your start time</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {times.map((x) => (
                          <TimeChip key={x.getTime()} label={fmtTime(x, tz)} on={time?.getTime() === x.getTime()} onPress={() => setTime(x)} t={t} />
                        ))}
                      </View>
                    </>
                  )}
                </>
              ) : (
                <>
                  {!time && (
                    <>
                      <Text style={{ color: t.muted, fontSize: 14 }}>1 · Pick a time</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        {times.map((x) => (
                          <TimeChip key={x.getTime()} label={(fmtDay(x, tz) === 'Today' ? '' : 'Tmrw ') + fmtTime(x, tz)} onPress={() => setTime(x)} t={t} />
                        ))}
                        {!times.length && <Muted>No free times today or tomorrow.</Muted>}
                      </View>
                    </>
                  )}
                  {time && (
                    <>
                      <Text style={{ color: t.muted, fontSize: 14 }}>Pick a service</Text>
                      {salon.services.map((v) => {
                        const ok = fits(salon, time, v.duration_min, busy);
                        return (
                          <ServiceRow key={v.id} v={v} on={svc?.id === v.id} ok={ok} note={ok ? null : 'doesn’t fit this time'}
                            price={priceFor(v, time)} full={pctFor(v, time) ? v.price_cents : null}
                            onPress={() => setSvc(v)} t={t} />
                        );
                      })}
                      {!start && <Pressable onPress={() => { setTime(null); setSvc(null); }}><Text style={{ color: t.brand, marginTop: 6 }}>Choose another time</Text></Pressable>}
                    </>
                  )}
                </>
              )}
              {!salon.is_sample && <View style={{ marginTop: 18 }}><ReviewList salonId={salon.id} /></View>}
            </ScrollView>
            <View style={{ padding: 20, paddingBottom: 20 + insets.bottom, gap: 10, borderTopWidth: 1, borderColor: t.line }}>
              {!userId && svc && time && <NameFields name={name} setName={setName} source={source} setSource={setSource} />}
              {err && <Text style={{ color: t.brand, fontSize: 15 }}>{err}</Text>}
              <Muted style={{ textAlign: 'center' }}>Pay at the salon. Free cancellation from My bookings.</Muted>
              <Button
                label={state === 'saving' ? 'Booking…' : svc && time ? `Book ${svc.name} · ${money(priceFor(svc, time))}` : svc ? 'Pick a start time' : 'Choose a service'}
                onPress={book} disabled={!svc || !time || state === 'saving' || (!userId && !name.trim())} />
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function ServiceRow({ v, on, ok, note, price, full, onPress, t }) {
  return (
    <Pressable disabled={!ok} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? t.brand : t.line, backgroundColor: t.card, opacity: ok ? 1 : 0.45 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>{v.name}</Text>
        <Text style={{ color: t.muted, fontSize: 14 }}>{v.duration_min} min{note ? ' · ' + note : ''}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: t.brand, fontSize: 17, fontWeight: '700' }}>{money(price)}</Text>
        {full != null && <Text style={{ color: t.muted, fontSize: 13, textDecorationLine: 'line-through' }}>{money(full)}</Text>}
      </View>
    </Pressable>
  );
}

function TimeChip({ label, on, onPress, t }) {
  return (
    <Pressable onPress={onPress} style={{ height: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? t.brand : t.line, justifyContent: 'center', backgroundColor: t.card }}>
      <Text style={{ color: t.text, fontSize: 14, fontWeight: on ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}
