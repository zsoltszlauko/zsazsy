import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { SOURCES, useTheme } from '../lib/theme';
import { Button, Chip, H1, Muted } from '../components/ui';

// First screen. For testing, sign-in is a tap: no password, no SMS yet.
// Phone codes come in a later step, once an SMS sender is set up.
export default function Welcome() {
  const t = useTheme();
  const [name, setName] = useState('');
  const [source, setSource] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function start() {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) {
      setBusy(false);
      setErr(error.message.includes('Anonymous') ? 'Sign-in is switched off in Supabase. Turn on "Allow anonymous sign-ins".' : error.message);
      return;
    }
    await supabase.from('profiles').update({ name: name.trim(), source }).eq('id', data.user.id);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 90, gap: 18 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontFamily: 'Snell Roundhand', fontSize: 64, color: t.gold, fontWeight: '700' }}>Zsazsy</Text>
        <H1>Mama by day.{'\n'}Zsazsy by night.</H1>
        <Muted style={{ fontSize: 16 }}>Grab freed-up beauty appointments near you in Frisco, McKinney and Plano. A few taps, no phone calls.</Muted>

        <View style={{ gap: 8, marginTop: 10 }}>
          <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>Your first name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Ashley"
            placeholderTextColor={t.muted}
            autoComplete="given-name"
            textContentType="givenName"
            style={{ height: 52, borderRadius: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.text, paddingHorizontal: 16, fontSize: 17 }}
          />
        </View>

        <View style={{ gap: 8 }}>
          <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>How did you hear about us?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SOURCES.map((x) => <Chip key={x} label={x} small on={source === x} onPress={() => setSource(x)} />)}
          </View>
        </View>

        {err && <Text style={{ color: t.brand, fontSize: 15 }}>{err}</Text>}
        <Button label={busy ? 'One moment…' : 'Show me free times'} onPress={start} disabled={busy || !name.trim() || !source} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
