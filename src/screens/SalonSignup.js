import { useEffect, useState } from 'react';
import { alertAdmins } from '../lib/push';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { supabase } from '../lib/supabase';
import { CATS, useTheme } from '../lib/theme';
import { DEFAULT_HOURS, SERVICE_TEMPLATES } from '../lib/templates';
import { cityByName, useCities } from '../lib/cities';
import { FOUNDING_SPOTS, FREE_MONTHS, PRICES } from '../lib/pricing';
import { Button, Card, Chip, H1, Muted } from '../components/ui';
import LegalLinks from '../components/LegalLinks';
import { NameFields, signInGuest } from '../components/NameFields';

// A salon adds itself in one short form. Hours and services start from sensible
// defaults and can be changed right away. The salon goes live right away; the 3 free months start now.
export default function SalonSignup({ userId, onDone }) {
  const t = useTheme();
  const wide = useWindowDimensions().width >= 720;
  const cityList = useCities();
  const [name, setName] = useState('');
  const [cat, setCat] = useState(null);
  const [city, setCity] = useState(null);
  const [address, setAddress] = useState('');
  const [chairs, setChairs] = useState(2);
  const [busy, setBusy] = useState(false);
  const [spotsLeft, setSpotsLeft] = useState(null);
  const [billing, setBilling] = useState('monthly');

  // The first 13 real salons are founding salons.
  useEffect(() => {
    supabase.rpc('founding_taken').then(({ data }) => { if (data != null) setSpotsLeft(Math.max(0, FOUNDING_SPOTS - data)); });
  }, []);
  const [err, setErr] = useState(null);
  const [you, setYou] = useState('');
  const [source, setSource] = useState(null);

  async function save() {
    setBusy(true); setErr(null);
    let uid = userId;
    if (!uid) {
      try { uid = await signInGuest(you, source); } catch (e) { setBusy(false); setErr(e.message); return; }
    }
    const c = cityByName(cityList, city) || cityList[0];
    const lat = c.lat, lng = c.lng;
    const jitter = () => (Math.random() - 0.5) * 0.02;
    const { data: salon, error } = await supabase.from('salons').insert({
      owner_id: uid, name: name.trim(), category: cat, city, address: address.trim() || `${city}, ${c.state}`, timezone: c.timezone,
      lat: lat + jitter(), lng: lng + jitter(), chairs, billing,
    }).select('id').single();
    if (error) { setBusy(false); setErr(error.message); return; }
    alertAdmins(salon.id, 'salon');
    const h = await supabase.from('salon_hours').insert(DEFAULT_HOURS.map((x) => ({ ...x, salon_id: salon.id })));
    const s = await supabase.from('services').insert(SERVICE_TEMPLATES[cat].map(([n, m, p]) => ({ salon_id: salon.id, name: n, duration_min: m, price_cents: p })));
    if (address.trim()) await supabase.functions.invoke('geocode', { body: { salon_id: salon.id } }).catch(() => {}); // pin at the real address
    setBusy(false);
    if (h.error || s.error) { setErr((h.error || s.error).message); return; }
    onDone();
  }

  const input = { height: 50, borderRadius: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.text, paddingHorizontal: 14, fontSize: 16 };
  const label = { color: t.text, fontWeight: '600', fontSize: 15 };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 16, paddingBottom: 60, width: '100%', maxWidth: 1100, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6, marginTop: 4 }}>
          <Text style={{ color: t.brand, fontSize: 13, fontWeight: '800', letterSpacing: 2 }}>FOR SALONS</Text>
          <Text style={{ fontFamily: 'Georgia', letterSpacing: -0.5, fontSize: wide ? 40 : 30, color: t.gold, fontWeight: '700' }}>An empty chair? Never, <Text style={{ fontStyle: 'italic' }}>dahling.</Text></Text>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>Turn cancellations into bookings — moms nearby grab your freed-up times in seconds.</Text>
        </View>

        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
          {[
            ['💺', 'Fill cancellations in seconds', 'A client cancels? The time goes straight to moms nearby who are free right then.'],
            ['📲', 'One-tap last-minute openings', 'Slow afternoon? Post an opening, add a discount if you like, and watch it fill.'],
            ['💸', 'No commission. No contract.', 'One flat monthly price. Every dollar from your clients stays yours.'],
          ].map(([icon, title, body]) => (
            <Card key={title} style={{ flex: wide ? 1 : undefined, gap: 6 }}>
              <Text style={{ fontSize: 26 }}>{icon}</Text>
              <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{title}</Text>
              <Muted>{body}</Muted>
            </Card>
          ))}
        </View>

        <View style={{ borderRadius: 18, borderWidth: 2, borderColor: t.gold, backgroundColor: t.card, padding: 18, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <Text style={{ fontFamily: 'Georgia', fontSize: 20, fontWeight: '700', color: t.text }}>Founding salon</Text>
            {spotsLeft != null && (
              <View style={{ backgroundColor: spotsLeft > 0 ? t.brand : t.muted, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>{spotsLeft > 0 ? `${spotsLeft <= 5 ? "Only " : ""}${spotsLeft} of ${FOUNDING_SPOTS} spots left` : 'All founding spots taken'}</Text>
              </View>
            )}
          </View>
          <Text style={{ color: t.text, fontSize: 17 }}>
            <Text style={{ fontWeight: '800', color: t.gold }}>{FREE_MONTHS} months free</Text>, then <Text style={{ fontWeight: '800', color: t.brand }}>${PRICES.founding.monthly}/month, locked in while you stay</Text> <Text style={{ color: t.muted, fontSize: 14 }}>+ tax</Text>
          </Text>
          <Muted>The first {FOUNDING_SPOTS} salons keep this price for as long as they stay with us. After that it’s ${PRICES.regular.monthly}/month. Pay yearly and get 2 months free (${PRICES.founding.yearly}/year).</Muted>
        </View>

        <Text style={{ fontFamily: 'Georgia', letterSpacing: -0.5, fontSize: wide ? 30 : 26, color: t.gold, fontWeight: '700', textAlign: 'center', marginTop: 4 }}>You glow, <Text style={{ fontStyle: 'italic' }}>we grow.</Text></Text>

        <Text style={{ fontFamily: 'Georgia', fontSize: 22, fontWeight: '700', color: t.text, marginTop: 8 }}>Add your salon</Text>

        <View style={{ gap: 8 }}>
          <Text style={label}>Salon name</Text>
          <TextInput value={name} onChangeText={setName} placeholder="e.g. Bloom Nail Studio" placeholderTextColor={t.muted} style={input} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={label}>What do you do?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CATS.filter(([k]) => k !== 'all').map(([k, l]) => <Chip key={k} small label={l} on={cat === k} onPress={() => setCat(k)} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={label}>City</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cityList.map((x) => x.name).map((c) => <Chip key={c} small label={c} on={city === c} onPress={() => setCity(c)} />)}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={label}>Street address <Text style={{ color: t.muted, fontWeight: "400" }}>(for your pin on the map)</Text></Text>
          <TextInput value={address} onChangeText={setAddress} placeholder="e.g. 6959 Lebanon Rd, Suite 110" placeholderTextColor={t.muted} style={input} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={label}>How many clients can you serve at once?</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Button kind="secondary" label="−" onPress={() => setChairs((c) => Math.max(1, c - 1))} />
            <Text style={{ color: t.text, fontSize: 24, fontWeight: '700', minWidth: 30, textAlign: 'center' }}>{chairs}</Text>
            <Button kind="secondary" label="+" onPress={() => setChairs((c) => Math.min(20, c + 1))} />
            <Muted>chairs</Muted>
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={label}>After your {FREE_MONTHS} free months, pay</Text>
          {[['monthly', 'Monthly'], ['yearly', 'Yearly · 2 months free']].map(([k, l]) => {
            const tier = spotsLeft == null || spotsLeft > 0 ? 'founding' : 'regular';
            const on = billing === k;
            return (
              <Pressable key={k} onPress={() => setBilling(k)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? t.brand : t.line, backgroundColor: t.card }}>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>{l}</Text>
                <Text style={{ color: t.brand, fontWeight: '700', fontSize: 16 }}>${k === 'yearly' ? PRICES[tier].yearly + '/year' : PRICES[tier].monthly + '/month'} <Text style={{ color: t.muted, fontWeight: '400', fontSize: 13 }}>+ tax</Text></Text>
              </Pressable>
            );
          })}
          <Muted style={{ fontSize: 13 }}>Nothing to pay now. You can switch any time.</Muted>
        </View>
        <Muted>We start you with Mon–Sat, 9 AM–7 PM and typical services and prices. You can change everything on the next screen.</Muted>
        {!userId && (
          <Card style={{ gap: 10 }}>
            <Text style={{ color: t.text, fontWeight: '700' }}>About you</Text>
            <NameFields name={you} setName={setYou} source={source} setSource={setSource} />
          </Card>
        )}
        {err && <Text style={{ color: t.brand }}>{err}</Text>}
        <Button label={busy ? 'Saving…' : 'Add my salon'} onPress={save} disabled={busy || !name.trim() || !cat || !city || (!userId && !you.trim())} />
        <LegalLinks t={t} lead="By adding your salon you agree to our" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
