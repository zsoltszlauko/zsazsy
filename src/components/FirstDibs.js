import { useEffect, useState } from 'react';
import { alertAdmins } from '../lib/push';
import { Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { CATS, useTheme } from '../lib/theme';
import { Button, Card, Chip, H2, Muted, notify } from './ui';
import { NameFields, signInGuest } from './NameFields';
import { useCities } from '../lib/cities';

const TIMES = [['school', 'School hours'], ['morning', 'Mornings'], ['evening', 'Evenings'], ['weekend', 'Weekends']];
const toggle = (arr, k) => (arr.includes(k) ? arr.filter((x) => x !== k) : [...arr, k]);

// "First dibs": a mom says what she wants and when, and leaves her email.
// We tell her when a matching time frees up.
export default function FirstDibs({ userId, title = 'Join Zsazsy free, dahling', intro }) {
  const t = useTheme();
  const CITIES = useCities().map((c) => c.name);
  const [email, setEmail] = useState('');
  const [cats, setCats] = useState([]);
  const [cities, setCities] = useState([]);
  const [times, setTimes] = useState([]);
  const [name, setName] = useState('');
  const [source, setSource] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!userId) return;
    supabase.from('alerts').select('*').eq('user_id', userId).maybeSingle().then(({ data }) => {
      if (data) { setEmail(data.email); setCats(data.categories); setCities(data.cities); setTimes(data.times); setDone(true); }
    });
  }, [userId]);

  const okEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const needName = !userId;
  const ready = okEmail && (!needName || name.trim());

  async function save() {
    setSaving(true);
    try {
      const uid = userId || (await signInGuest(name, source));
      const row = { user_id: uid, email: email.trim().toLowerCase(), categories: cats, cities, times, active: true };
      const { data: saved, error } = await supabase.from('alerts').upsert(row, { onConflict: 'user_id' }).select('id').single();
      if (error) throw new Error(error.message);
      alertAdmins(saved?.id, 'mom');
      setDone(true);
    } catch (e) {
      notify('Couldn’t save', e.message);
    }
    setSaving(false);
  }

  if (done) {
    return (
      <Card style={{ gap: 6, borderColor: t.gold }}>
        <Text style={{ fontFamily: 'Georgia', letterSpacing: -0.5, fontSize: 30, color: t.gold, fontWeight: '700' }}>You’re in, dahling! 💋</Text>
        <Muted>We’ll email {email} the moment a time that fits you frees up.</Muted>
        <Text onPress={() => setDone(false)} style={{ color: t.brand, fontWeight: '700', marginTop: 4 }}>Change what I’m looking for</Text>
      </Card>
    );
  }

  const input = { height: 48, borderRadius: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, color: t.text, paddingHorizontal: 14, fontSize: 16 };
  return (
    <Card style={{ gap: 12, borderColor: t.gold }}>
      <H2>{title}</H2>
      <Muted>{intro || 'Sign up in 30 seconds: tell us what you’d love and when you’re free. We’ll email you when a matching time frees up, and when new salons join near you. Always free for moms.'}</Muted>
      <Text style={{ color: t.text, fontWeight: '600' }}>What would you love?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CATS.filter(([k]) => k !== 'all').map(([k, l]) => <Chip key={k} small label={l} on={cats.includes(k)} onPress={() => setCats((a) => toggle(a, k))} />)}
      </View>
      <Text style={{ color: t.text, fontWeight: '600' }}>Where?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CITIES.map((c) => <Chip key={c} small label={c} on={cities.includes(c)} onPress={() => setCities((a) => toggle(a, c))} />)}
      </View>
      <Text style={{ color: t.text, fontWeight: '600' }}>When are you usually free?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TIMES.map(([k, l]) => <Chip key={k} small label={l} on={times.includes(k)} onPress={() => setTimes((a) => toggle(a, k))} />)}
      </View>
      <TextInput value={email} onChangeText={setEmail} placeholder="Your email" placeholderTextColor={t.muted} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" style={input} />
      {needName && <NameFields name={name} setName={setName} source={source} setSource={setSource} />}
      <Button label={saving ? 'Saving…' : 'Join free'} onPress={save} disabled={!ready || saving} />
      <Muted style={{ fontSize: 12 }}>Only emails about free times and new salons. Unsubscribe anytime.</Muted>
    </Card>
  );
}
