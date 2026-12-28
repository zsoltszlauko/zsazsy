import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';

export const ADMIN_EMAIL = 'zsazsyapp@gmail.com';

// Opened with zsazsy.com/?admin. Signs in with a one-time code sent by email.
export default function AdminLogin({ t, onDone }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const send = async () => {
    setBusy(true); setMsg('');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: 'https://zsazsy.com/?admin' },
    });
    setBusy(false);
    if (error) setMsg('Could not send: ' + error.message);
    else { setSent(true); setMsg('Check your inbox. Tap the link in the email, or type the code here.'); }
  };
  const verify = async () => {
    setBusy(true); setMsg('');
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setMsg('That code did not work: ' + error.message);
    else onDone?.();
  };

  const input = { borderWidth: 1, borderColor: t.gold, borderRadius: 12, paddingHorizontal: 14, height: 48, fontSize: 17, color: t.text, backgroundColor: t.bg };
  const btn = (on) => ({ backgroundColor: t.brand, borderRadius: 24, height: 48, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.5 });
  return (
    <View style={{ margin: 16, padding: 20, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: t.gold, backgroundColor: t.card, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
      <Text style={{ fontFamily: 'Georgia', fontSize: 26, fontWeight: '700', color: t.gold }}>Admin sign in</Text>
      <TextInput value={email} onChangeText={setEmail} placeholder="Your admin email" placeholderTextColor="#998" autoCapitalize="none" keyboardType="email-address" autoComplete="email" style={input} editable={!sent} />
      {!sent && (
        <Pressable disabled={busy || !email.includes('@')} onPress={send} style={btn(!busy && email.includes('@'))}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{busy ? 'Sending…' : 'Email me a sign-in code'}</Text>
        </Pressable>
      )}
      {sent && (
        <>
          <TextInput value={code} onChangeText={setCode} placeholder="Code from the email" placeholderTextColor="#998" keyboardType="number-pad" autoComplete="one-time-code" style={input} />
          <Pressable disabled={busy || code.trim().length < 6} onPress={verify} style={btn(!busy && code.trim().length >= 6)}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{busy ? 'Checking…' : 'Sign in'}</Text>
          </Pressable>
          <Pressable onPress={() => { setSent(false); setCode(''); setMsg(''); }}><Text style={{ color: t.brand, textAlign: 'center' }}>Use another email</Text></Pressable>
        </>
      )}
      {!!msg && <Text style={{ color: t.text, fontSize: 14 }}>{msg}</Text>}
    </View>
  );
}
