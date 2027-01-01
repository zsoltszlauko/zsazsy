import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { CATS, useTheme } from '../lib/theme';
import { Card, Muted } from './ui';

const FOUNDING = 13;

// Public "Zsazsy is growing" card: real salons that joined, founding spots left, and (once it's worth showing) how many moms signed up.
export default function GrowthCard({ onJoin }) {
  const t = useTheme();
  const [g, setG] = useState(null);
  useEffect(() => { supabase.rpc('growth_stats').then(({ data }) => data && setG(data)); }, []);
  if (!g) return null;
  const salons = g.salons || [];
  const left = Math.max(0, FOUNDING - (g.founding || 0));
  const cat = (k) => (CATS.find((c) => c[0] === k) || [k, ''])[1];
  return (
    <Card style={{ marginHorizontal: 20, marginTop: 14, gap: 10, borderColor: t.gold }}>
      <Text style={{ fontFamily: 'Georgia', fontSize: 24, fontWeight: '700', color: t.gold }}>Zsazsy is growing 💋</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {salons.length > 0 && <View style={{ backgroundColor: '#8E1B32', borderRadius: 20, paddingVertical: 5, paddingHorizontal: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{salons.length} {salons.length === 1 ? 'salon' : 'salons'} joined</Text>
        </View>}
        <View style={{ borderWidth: 1, borderColor: t.gold, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 12 }}>
          <Text style={{ color: t.gold, fontWeight: '800', fontSize: 13 }}>{left} of {FOUNDING} founding spots left</Text>
        </View>
        {g.moms >= 10 && (
          <View style={{ borderWidth: 1, borderColor: t.gold, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 12 }}>
            <Text style={{ color: t.gold, fontWeight: '800', fontSize: 13 }}>{g.moms} moms on the list</Text>
          </View>
        )}
      </View>
      {salons.length ? (
        <View style={{ gap: 6 }}>
          {salons.slice(0, 8).map((s, i) => (
            <Text key={i} style={{ color: t.text, fontSize: 15 }}>
              <Text style={{ fontWeight: '700' }}>{s.name}</Text><Text style={{ color: t.muted }}> · {cat(s.category)} · {s.city}</Text>
            </Text>
          ))}
          {salons.length > 8 && <Muted>+{salons.length - 8} more</Muted>}
        </View>
      ) : (
        <Muted>The first salons are joining now. Every new salon shows up here.</Muted>
      )}
      <Muted>Join free, and you’ll hear first when new salons join and post free time.</Muted>
      {onJoin && (
        <Pressable onPress={onJoin} style={({ pressed }) => ({ alignSelf: 'flex-start', backgroundColor: t.brand, borderRadius: 22, paddingVertical: 10, paddingHorizontal: 18, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>Join free →</Text>
        </Pressable>
      )}
    </Card>
  );
}
