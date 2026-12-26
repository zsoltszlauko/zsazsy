import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { SUPABASE_URL, supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { Button, Card, H2, Muted, confirmAsk, notify } from './ui';

const newToken = () => {
  const a = new Uint8Array(32);
  (globalThis.crypto || window.crypto).getRandomValues(a);
  return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('');
};

// The salon's own calendar link: added once to Google Calendar or the iPhone calendar,
// every Zsazsy booking then shows up there by itself.
export default function SalonCalendar({ salon }) {
  const t = useTheme();
  const [token, setToken] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    supabase.from('salon_secrets').select('calendar_token').eq('salon_id', salon.id).maybeSingle()
      .then(({ data }) => setToken(data?.calendar_token ?? ''));
  }, [salon.id]);

  if (token === null) return null;
  if (!token) return <Card><Muted>The calendar link isn’t ready yet. Pull down to refresh.</Muted></Card>;
  const url = `${SUPABASE_URL}/functions/v1/salon-calendar?token=${token}`;
  const webcal = url.replace(/^https:/, 'webcal:');

  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { notify('Copy this link', url); }
  }
  async function renew() {
    const ok = await confirmAsk('Make a new link?', 'The old link stops working. You’ll need to add the new one to your calendar again.', 'Make new link');
    if (!ok) return;
    const tk = newToken();
    const { error } = await supabase.from('salon_secrets').update({ calendar_token: tk }).eq('salon_id', salon.id);
    if (error) notify('Couldn’t change it', error.message); else setToken(tk);
  }

  const step = (n, s) => (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ color: t.brand, fontWeight: '800', width: 18 }}>{n}</Text>
      <Text style={{ color: t.text, flex: 1, fontSize: 15 }}>{s}</Text>
    </View>
  );

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 10 }}>
        <H2>Your bookings in your calendar</H2>
        <Muted>Add this link once, and every Zsazsy booking appears in your calendar by itself, with the service and the client’s name.</Muted>
        <Text selectable style={{ color: t.muted, fontSize: 12, backgroundColor: t.bg, borderRadius: 10, padding: 10 }} numberOfLines={2}>{url}</Text>
        <Button label={copied ? 'Copied ✓' : 'Copy link'} onPress={copy} />
      </Card>
      <Card style={{ gap: 10 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>Google Calendar</Text>
        {step(1, 'On a computer, open calendar.google.com.')}
        {step(2, 'On the left, next to “Other calendars”, press ＋ and choose “From URL”.')}
        {step(3, 'Paste the link and press “Add calendar”.')}
        <Muted style={{ fontSize: 13 }}>Google checks the link by itself every few hours, so a brand-new booking can take a while to show up there. The app always shows it right away.</Muted>
      </Card>
      <Card style={{ gap: 10 }}>
        <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>iPhone calendar</Text>
        <Muted>Tap below on your iPhone, then “Subscribe”.</Muted>
        <Button kind="secondary" label="Add to iPhone calendar" onPress={() => (Platform.OS === 'web' ? (window.location.href = webcal) : Linking.openURL(webcal))} />
      </Card>
      <Pressable onPress={renew} style={{ alignSelf: 'center', padding: 8 }}>
        <Text style={{ color: t.muted, fontSize: 13, textDecorationLine: 'underline' }}>Shared the link by mistake? Make a new one</Text>
      </Pressable>
    </View>
  );
}
