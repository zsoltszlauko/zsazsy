import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { pushState, turnOnPush } from '../lib/push';
import { Card, Muted } from './ui';

// "Get pop-ups on your phone": freed-up times that match her first-dibs choices pop up like a text.
export default function PushCard({ userId, salon, admin }) {
  const t = useTheme();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (Platform.OS === 'web') pushState().then(setState).catch(() => setState('unsupported')); }, []);
  if (Platform.OS !== 'web' || !state || state === 'unsupported') return null;

  async function on() {
    setBusy(true); setMsg(null);
    try { const s = await turnOnPush(userId); setState(s); if (s === 'denied') setMsg('Pop-ups are blocked. Allow notifications for zsazsy.com in your browser settings.'); }
    catch (e) { setMsg(e.message); }
    setBusy(false);
  }

  return (
    <Card style={{ borderWidth: 2, borderColor: t.gold, gap: 8 }}>
      <Text style={{ fontFamily: 'Georgia', fontSize: 20, fontWeight: '700', color: t.text }}>{admin ? '🔔 Sign-up alerts on your phone' : salon ? '🔔 Booking alerts on your phone' : '🔔 Get pop-ups on your phone'}</Text>
      <View style={{ backgroundColor: t.bg, borderRadius: 14, borderWidth: 1, borderColor: t.line, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: '#F7E4E1', alignItems: 'center', justifyContent: 'center' }}>
          <Image source={require('../../assets/kiss-pop.png')} style={{ width: 36, height: 22 }} resizeMode="contain" accessibilityLabel="Lipstick kiss" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 14 }}>{admin ? '💋 New mama signed up!' : salon ? '💋 New booking!' : '💋 Free time near you'}</Text>
          <Text style={{ color: t.muted, fontSize: 14 }}>{admin ? 'Example: a new mom in Frisco, with the new totals.' : salon ? 'Example: a mom booked Gel polish, Tue 3:00 PM.' : 'Example: Today 3–4 PM for nails. Tap to grab it!'}</Text>
        </View>
      </View>
      {state === 'on' && <Text style={{ color: t.brand, fontWeight: '700' }}>{admin ? '✓ Sign-up alerts are on. Every new mama and salon pops up on this phone, with the totals.' : salon ? '✓ Booking alerts are on. Every new booking and cancellation pops up on this phone.' : '✓ Pop-ups are on, dahling. We’ll ping you when a time frees up that matches your picks.'}</Text>}
      {state === 'homescreen' && (
        <Muted>On iPhone: tap <Text style={{ fontWeight: '700' }}>Share ⬆︎</Text>, then <Text style={{ fontWeight: '700' }}>Add to Home Screen</Text>. Open Zsazsy from your Home Screen and tap here again.</Muted>
      )}
      {state === 'denied' && <Muted>Pop-ups are blocked. Allow notifications for zsazsy.com in your browser settings, then reload.</Muted>}
      {state === 'off' && (
        <>
          <Muted>{admin ? 'Hello, the first sign-ups are here! Every new mama on the first-dibs list and every new salon pops up on this phone, with the running totals.' : salon ? 'Know the second a mama books you or frees up her slot — like a text. Turn it on on each phone you use.' : userId ? 'Freed-up times that match your first-dibs picks pop up the second they free up — like a text.' : 'Fill in First dibs above, then turn pop-ups on.'}</Muted>
          <Pressable onPress={on} disabled={busy || !userId} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: 'flex-start', height: 42, paddingHorizontal: 18, borderRadius: 21, justifyContent: 'center', backgroundColor: t.brand, opacity: busy || !userId ? 0.5 : pressed ? 0.8 : 1 })}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>{busy ? 'Turning on…' : admin ? 'Turn on sign-up alerts' : salon ? 'Turn on booking alerts' : 'Turn on pop-ups'}</Text>
          </Pressable>
        </>
      )}
      {!!msg && <Text style={{ color: t.brand }}>{msg}</Text>}
    </Card>
  );
}
