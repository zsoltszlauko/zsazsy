import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { Button, H2, Muted } from './ui';

const GOLD = '#D9A520';
export const Stars = ({ n, size = 16 }) => <Text style={{ color: GOLD, fontSize: size }}>{'★'.repeat(n)}<Text style={{ opacity: 0.3 }}>{'★'.repeat(5 - n)}</Text></Text>;

// The latest reviews of a salon: stars, first name, and what she wrote.
export function ReviewList({ salonId, limit = 3 }) {
  const t = useTheme();
  const [rows, setRows] = useState(null);
  const [all, setAll] = useState(false);
  useEffect(() => { supabase.rpc('salon_reviews', { s: salonId, lim: 20 }).then(({ data }) => setRows(data || [])); }, [salonId]);
  if (!rows || !rows.length) return null;
  const avg = (rows.reduce((x, r) => x + r.rating, 0) / rows.length).toFixed(1);
  const shown = all ? rows : rows.slice(0, limit);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>Reviews</Text>
        <Text style={{ color: GOLD, fontSize: 16 }}>★ <Text style={{ color: t.text, fontWeight: '700' }}>{avg}</Text></Text>
        <Muted>({rows.length})</Muted>
      </View>
      {shown.map((r, i) => (
        <View key={i} style={{ gap: 2, borderTopWidth: i ? 1 : 0, borderTopColor: t.line, paddingTop: i ? 8 : 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Stars n={r.rating} size={14} />
            <Text style={{ color: t.text, fontWeight: '600', fontSize: 14 }}>{r.name}</Text>
            <Muted style={{ fontSize: 12 }}>{new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Muted>
          </View>
          {!!r.body && <Text style={{ color: t.text, fontSize: 14 }}>{r.body}</Text>}
        </View>
      ))}
      {rows.length > limit && (
        <Pressable onPress={() => setAll(!all)}><Text style={{ color: t.brand, fontWeight: '700' }}>{all ? 'Show less' : `Show all ${rows.length} reviews`}</Text></Pressable>
      )}
    </View>
  );
}

// After a visit: pick 1–5 stars and, if she likes, write a few words.
export function RateSheet({ booking, initial, onClose, onSave }) {
  const t = useTheme();
  const [stars, setStars] = useState(initial || 0);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 }}>
        <View style={{ backgroundColor: t.bg, borderRadius: 20, borderWidth: 1, borderColor: t.gold, padding: 20, gap: 14, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          <H2>How was {booking.salons.name}?</H2>
          <Muted>{booking.services.name}</Muted>
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setStars(n)} hitSlop={6} accessibilityLabel={`${n} stars`}>
                <Text style={{ fontSize: 40, color: GOLD }}>{n <= stars ? '★' : '☆'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={body} onChangeText={setBody} maxLength={500} multiline placeholder="Tell other mamas about it (optional)" placeholderTextColor={t.muted}
            style={{ minHeight: 90, borderRadius: 12, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.text, padding: 12, fontSize: 15, textAlignVertical: 'top' }} />
          <Button label={saving ? 'Saving…' : 'Post review'} disabled={!stars || saving} onPress={async () => { setSaving(true); await onSave(stars, body.trim()); setSaving(false); }} />
          <Pressable onPress={onClose} style={{ alignSelf: 'center' }}><Text style={{ color: t.muted }}>Not now</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}
