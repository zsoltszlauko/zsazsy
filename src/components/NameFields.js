import { Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { SOURCES, useTheme } from '../lib/theme';
import { Chip } from './ui';

// First name and "how did you hear about us", asked only when someone first books
// (or adds a salon). Browsing free times needs no sign-in at all.
export function NameFields({ name, setName, source, setSource }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 6 }}>
        <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>Your first name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Ashley"
          placeholderTextColor={t.muted}
          autoComplete="given-name"
          textContentType="givenName"
          style={{ height: 48, borderRadius: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.text, paddingHorizontal: 14, fontSize: 16 }}
        />
      </View>
      <View style={{ gap: 6 }}>
        <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>How did you hear about us? <Text style={{ color: t.muted, fontWeight: '400' }}>(optional)</Text></Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SOURCES.map((x) => <Chip key={x} label={x} small on={source === x} onPress={() => setSource(source === x ? null : x)} />)}
        </View>
      </View>
    </View>
  );
}

// Creates a guest account for this phone and saves the name and source. Returns the user id.
export async function signInGuest(name, source) {
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw new Error(error.message);
  // A mom who came through a salon's shared link or QR code is counted for that salon.
  let ref = null;
  try { ref = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('ref') : null; } catch (e) {}
  const src = source || (ref && /^[0-9a-f]{8}$/i.test(ref) ? `salon:${ref}` : ref && /^m[0-9a-f]{8}$/i.test(ref) ? `friend:${ref.slice(1)}` : null);
  await supabase.from('profiles').update({ name: name.trim(), source: src }).eq('id', data.user.id);
  return data.user.id;
}
