import { useMemo, useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';
import QRCode from 'qrcode';
import { useTheme } from '../lib/theme';
import { Card, Muted } from './ui';

// Lets a salon share Zsazsy with its clients: one tap to share, copy the link, or show / save a QR code.
// The link carries the salon's ref so we can see which salon brought which mom. When the app is out,
// the same link can open the app.
export function salonLink(salon) {
  return `https://zsazsy.com/?ref=${String(salon.id).slice(0, 8)}`;
}

function QR({ text, size = 168, color = '#1A0F11' }) {
  const m = useMemo(() => QRCode.create(text, { errorCorrectionLevel: 'M' }).modules, [text]);
  const n = m.size, cell = Math.floor(size / (n + 2)), pad = Math.floor((size - cell * n) / 2);
  const rows = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!m.get(y, x)) { x++; continue; }
      let w = 1; while (x + w < n && m.get(y, x + w)) w++;
      rows.push(<View key={`${y}-${x}`} style={{ position: 'absolute', left: pad + x * cell, top: pad + y * cell, width: w * cell, height: cell, backgroundColor: color }} />);
      x += w;
    }
  }
  return <View style={{ width: size, height: size, backgroundColor: '#fff', borderRadius: 12 }} accessibilityLabel="QR code to Zsazsy">{rows}</View>;
}

export default function ShareCard({ salon }) {
  const t = useTheme();
  const [msg, setMsg] = useState(null);
  const link = salonLink(salon);
  const text = `Book my freed-up times on Zsazsy — last-minute slots pop up the moment they free up, dahling 💋 ${link}`;
  const flash = (s) => { setMsg(s); setTimeout(() => setMsg(null), 2500); };

  async function share() {
    try {
      if (Platform.OS === 'web') {
        if (navigator.share) await navigator.share({ title: `${salon.name} on Zsazsy`, text, url: link });
        else { await navigator.clipboard.writeText(text); flash('Copied — paste it anywhere'); }
      } else await Share.share({ message: text, url: link });
    } catch (e) { /* closed the share sheet */ }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); flash('Link copied'); } catch (e) { flash(link); }
  }
  async function download() {
    try {
      const url = await QRCode.toDataURL(link, { width: 1024, margin: 2, color: { dark: '#1A0F11', light: '#FFFFFF' } });
      const a = document.createElement('a'); a.href = url; a.download = `zsazsy-qr-${salon.name.replace(/[^\w]+/g, '-').toLowerCase()}.png`; a.click();
    } catch (e) { flash('Couldn’t save the QR'); }
  }

  const btn = (label, onPress, solid) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 42, paddingHorizontal: 16, borderRadius: 21, justifyContent: 'center', backgroundColor: solid ? t.brand : 'transparent', borderWidth: 1, borderColor: solid ? t.brand : t.gold, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: solid ? '#fff' : t.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );

  return (
    <Card style={{ borderWidth: 2, borderColor: t.gold, gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <QR text={link} />
        <View style={{ flex: 1, minWidth: 220, gap: 8 }}>
          <Text style={{ fontFamily: 'Georgia', fontSize: 20, fontWeight: '700', color: t.text }}>Share Zsazsy with your clients</Text>
          <Muted>Send the link or put the QR code at your front desk. Moms who join get your freed-up times first.</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {btn('Share', share, true)}
            {Platform.OS === 'web' && btn('Copy link', copy)}
            {Platform.OS === 'web' && btn('Save QR', download)}
          </View>
          <Text selectable style={{ color: t.muted, fontSize: 13 }}>{msg || link}</Text>
        </View>
      </View>
    </Card>
  );
}
