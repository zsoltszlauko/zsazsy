import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { alertAdmins } from '../lib/push';
import { supabase } from '../lib/supabase';
import { notify } from './ui';
import { CATS } from '../lib/theme';
import { useCities } from '../lib/cities';

const TIMES = [['school', 'School hours'], ['morning', 'Mornings'], ['evening', 'Evenings'], ['weekend', 'Weekends']];
import { signInGuest } from './NameFields';

// Any "Join free" button on the page calls goToJoin(): it scrolls to this card and puts the cursor in First name.
const nameRef = { current: null };
const boxRef = { current: null };
export function goToJoin() {
  try {
    const el = nameRef.current || boxRef.current;
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => { try { nameRef.current?.focus?.(); } catch (e) {} }, 350);
  } catch (e) {}
}

// The simplest way in for moms: first name + email, one button. Details are optional, later.

// After joining: how to put Zsazsy on the Home Screen (on iPhone, pop-ups only work from there).
function homeTip() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  let standalone = false;
  try { standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) {}
  if (standalone) return null;
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  if (!ios && !android) return null;
  return (
    <View style={{ marginTop: 6, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 12, gap: 4 }}>
      <Text style={{ color: '#D9B46A', fontWeight: '800', fontSize: 15 }}>📲 Add Zsazsy to your Home Screen</Text>
      <Text style={{ color: '#F7E4E1', fontSize: 14 }}>{ios ? 'Tap Share (the square with the arrow), then “Add to Home Screen”. Pop-ups on iPhone work from there.' : 'Tap the ⋮ menu, then “Add to Home screen”. Zsazsy opens like an app.'}</Text>
    </View>
  );
}

async function signOut() {
  try { await supabase.auth.signOut(); } catch (e) {}
  try { window.location.reload(); } catch (e) {}
}

export default function QuickJoin({ userId, onMore }) {
  const { width } = useWindowDimensions();
  const wide = width >= 640;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [uid, setUid] = useState(userId);
  const [pick, setPick] = useState({ categories: [], cities: [], times: [] });
  const CITIES = useCities().map((c) => c.name);

  useEffect(() => {
    if (!userId) return;
    setUid(userId);
    supabase.from('alerts').select('categories,cities,times').eq('user_id', userId).maybeSingle().then(({ data }) => {
      if (data) {
        setDone(true);
        setPick({ categories: data.categories || [], cities: data.cities || [], times: data.times || [] });
        if ((data.categories || []).length || (data.cities || []).length || (data.times || []).length) setSaved(true);
      }
    });
  }, [userId]);

  const [saved, setSaved] = useState(false);
  function toggle(field, k) {
    const arr = pick[field];
    setPick({ ...pick, [field]: arr.includes(k) ? arr.filter((x) => x !== k) : [...arr, k] });
    setSaved(false);
  }
  async function savePicks() {
    const id = uid || userId;
    if (!id) return;
    const { error } = await supabase.from('alerts').update({ ...pick, active: true }).eq('user_id', id);
    if (error) notify('Couldn’t save', error.message); else setSaved(true);
  }

  const ok = name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  async function join() {
    setSaving(true);
    try {
      const uid = userId || (await signInGuest(name, null));
      setUid(uid);
      if (userId && name.trim()) await supabase.from('profiles').update({ name: name.trim() }).eq('id', uid);
      const { data, error } = await supabase.from('alerts')
        .upsert({ user_id: uid, email: email.trim().toLowerCase(), categories: [], cities: [], times: [], active: true }, { onConflict: 'user_id' })
        .select('id').single();
      if (error) throw new Error(error.message);
      alertAdmins(data?.id, 'mom');
      setDone(true);
    } catch (e) { notify('Couldn’t save', e.message); }
    setSaving(false);
  }

  const box = { marginHorizontal: 16, marginTop: 10, borderRadius: 20, backgroundColor: '#8E1B32', padding: wide ? 22 : 18, gap: 12, borderWidth: 2, borderColor: '#D9B46A' };
  const input = { flex: wide ? 1 : undefined, height: 52, borderRadius: 14, backgroundColor: '#fff', color: '#1A0F11', paddingHorizontal: 16, fontSize: 17 };

  if (done && saved) {
    const catName = (k) => (CATS.find(([c]) => c === k) || [k, k])[1];
    const timeName = (k) => (TIMES.find(([c]) => c === k) || [k, k])[1];
    const line = [
      pick.categories.length ? pick.categories.map(catName).join(', ') : 'Any service',
      pick.cities.length ? pick.cities.join(', ') : 'Any city',
      pick.times.length ? pick.times.map(timeName).join(', ') : 'Any time',
    ].join(' · ');
    return (
      <View ref={(r) => { boxRef.current = r; }} style={box}>
        <Text style={{ fontFamily: 'Georgia', fontSize: wide ? 30 : 26, fontWeight: '700', color: '#fff' }}>You’re all set, dahling! 💋</Text>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, padding: 12 }}>
          <Text style={{ color: '#D9B46A', fontWeight: '800', fontSize: 13, letterSpacing: 1 }}>YOUR PICKS</Text>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 4 }}>{line}</Text>
        </View>
        <Text style={{ color: '#F7E4E1', fontSize: 16 }}>We’ll let you know the moment a salon near you posts a free time that fits. 💅</Text>
        {homeTip()}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Text onPress={() => setSaved(false)} style={{ color: '#D9B46A', fontWeight: '800', fontSize: 15 }}>Change my picks →</Text>
          <Text onPress={signOut} style={{ color: '#F7E4E1', fontSize: 13, textDecorationLine: 'underline' }}>Not you? Sign out</Text>
        </View>
      </View>
    );
  }

  if (done) {
    const chip = (field, k, l) => {
      const on = pick[field].includes(k);
      return (
        <Pressable key={k} onPress={() => toggle(field, k)} style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: '#D9B46A', backgroundColor: on ? '#D9B46A' : 'transparent' }}>
          <Text style={{ color: on ? '#1A0A0E' : '#fff', fontWeight: '800', fontSize: 15 }}>{on ? '✓ ' : ''}{l}</Text>
        </Pressable>
      );
    };
    const label = (txt) => <Text style={{ color: '#D9B46A', fontWeight: '800', fontSize: 15, marginTop: 4 }}>{txt}</Text>;
    const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 };
    return (
      <View ref={(r) => { boxRef.current = r; }} style={box}>
        <Text style={{ fontFamily: 'Georgia', fontSize: wide ? 30 : 26, fontWeight: '700', color: '#fff' }}>You’re in, dahling! 💋</Text>
        <Text style={{ color: '#F7E4E1', fontSize: 16 }}>Now tap what you’d love, then Save.</Text>
        {label('What would you love?')}
        <View style={row}>{CATS.filter(([k]) => k !== 'all').map(([k, l]) => chip('categories', k, l))}</View>
        {label('Where?')}
        <View style={row}>{CITIES.map((c) => chip('cities', c, c))}</View>
        {label('When are you free?')}
        <View style={row}>{TIMES.map(([k, l]) => chip('times', k, l))}</View>
        {homeTip()}
        <Pressable onPress={savePicks} accessibilityRole="button" style={({ pressed }) => ({ marginTop: 6, height: 52, borderRadius: 26, backgroundColor: '#D9B46A', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: '#1A0A0E', fontWeight: '900', fontSize: 18 }}>{saved ? '✓ Saved' : 'Save 💋'}</Text>
        </Pressable>
        <Text style={{ color: '#F7E4E1', fontSize: 14 }}>{saved ? 'Saved! When a salon posts a free time that matches, we’ll let you know right away.' : 'When a salon’s free time matches your picks, we’ll let you know right away.'}</Text>
      </View>
    );
  }

  return (
    <View ref={(r) => { boxRef.current = r; }} style={box}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Image source={require('../../assets/kiss-pop.png')} style={{ width: 56, height: 34 }} resizeMode="contain" accessibilityLabel="Lipstick kiss" />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#D9B46A', fontWeight: '800', letterSpacing: 2, fontSize: 12 }}>ALWAYS FREE</Text>
          <Text style={{ fontFamily: 'Georgia', fontSize: wide ? 32 : 26, fontWeight: '700', color: '#fff' }}>Join Zsazsy in 10 seconds</Text>
          <Text style={{ color: '#F7E4E1', fontSize: 15, marginTop: 2 }}>For moms, businesswomen, grandmas & young women 💅</Text>
        </View>
      </View>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 10 }}>
        <TextInput ref={(r) => { nameRef.current = r; }} value={name} onChangeText={setName} placeholder="First name" placeholderTextColor="#8A6A70" autoComplete="given-name" textContentType="givenName" style={input} />
        <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor="#8A6A70" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" style={input} onSubmitEditing={() => ok && join()} />
        <Pressable onPress={() => (ok ? join() : goToJoin())} disabled={saving} accessibilityRole="button" style={({ pressed }) => ({ height: 52, borderRadius: 26, paddingHorizontal: 26, backgroundColor: '#D9B46A', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: '#1A0A0E', fontWeight: '900', fontSize: 18 }}>{saving ? 'Joining…' : 'Join free 💋'}</Text>
        </Pressable>
      </View>
      <Text style={{ color: '#F7E4E1', fontSize: 13 }}>No password. No app to download. We email you when free time pops up near you.</Text>
    </View>
  );
}
