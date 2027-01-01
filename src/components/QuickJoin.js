import { useEffect, useState } from 'react';
import { Image, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { alertAdmins } from '../lib/push';
import { supabase } from '../lib/supabase';
import { notify } from './ui';
import { signInGuest } from './NameFields';

// The simplest way in for moms: first name + email, one button. Details are optional, later.
export default function QuickJoin({ userId, onMore }) {
  const { width } = useWindowDimensions();
  const wide = width >= 640;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!userId) return;
    supabase.from('alerts').select('id').eq('user_id', userId).maybeSingle().then(({ data }) => data && setDone(true));
  }, [userId]);

  const ok = name.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  async function join() {
    setSaving(true);
    try {
      const uid = userId || (await signInGuest(name, null));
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

  if (done) {
    return (
      <View style={box}>
        <Text style={{ fontFamily: 'Georgia', fontSize: wide ? 30 : 26, fontWeight: '700', color: '#fff' }}>You’re in, dahling! 💋</Text>
        <Text style={{ color: '#F7E4E1', fontSize: 16 }}>We’ll email you when free time pops up near you.</Text>
        {onMore && <Text onPress={onMore} style={{ color: '#D9B46A', fontWeight: '800', fontSize: 15 }}>Optional: tell us what you love & when you’re free →</Text>}
      </View>
    );
  }

  return (
    <View style={box}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Image source={require('../../assets/kiss-pop.png')} style={{ width: 56, height: 34 }} resizeMode="contain" accessibilityLabel="Lipstick kiss" />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#D9B46A', fontWeight: '800', letterSpacing: 2, fontSize: 12 }}>MOMS · ALWAYS FREE</Text>
          <Text style={{ fontFamily: 'Georgia', fontSize: wide ? 32 : 26, fontWeight: '700', color: '#fff' }}>Join Zsazsy in 10 seconds</Text>
        </View>
      </View>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 10 }}>
        <TextInput value={name} onChangeText={setName} placeholder="First name" placeholderTextColor="#8A6A70" autoComplete="given-name" textContentType="givenName" style={input} />
        <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor="#8A6A70" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" style={input} onSubmitEditing={() => ok && join()} />
        <Pressable onPress={join} disabled={!ok || saving} accessibilityRole="button" style={({ pressed }) => ({ height: 52, borderRadius: 26, paddingHorizontal: 26, backgroundColor: '#D9B46A', alignItems: 'center', justifyContent: 'center', opacity: !ok ? 0.6 : pressed ? 0.85 : 1 })}>
          <Text style={{ color: '#1A0A0E', fontWeight: '900', fontSize: 18 }}>{saving ? 'Joining…' : 'Join free 💋'}</Text>
        </Pressable>
      </View>
      <Text style={{ color: '#F7E4E1', fontSize: 13 }}>No password. No app to download. We email you when free time pops up near you.</Text>
    </View>
  );
}
