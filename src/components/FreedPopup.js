import { useEffect, useRef } from 'react';
import { Animated, Image, Platform, Pressable, Text, View } from 'react-native';
import { fmtDay, fmtRange } from '../lib/slots';
import { CATS, useTheme } from '../lib/theme';

// Pops up from the top the moment a time frees up that fits what she's looking for.
export default function FreedPopup({ item, onBook, onClose }) {
  const t = useTheme();
  const y = useRef(new Animated.Value(-260)).current;
  useEffect(() => {
    if (!item) return;
    y.setValue(-260);
    Animated.spring(y, { toValue: 0, useNativeDriver: Platform.OS !== 'web', friction: 7 }).start();
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(120);
    const timer = setTimeout(onClose, 20000);
    return () => clearTimeout(timer);
  }, [item]);
  if (!item) return null;
  const { salon: s, opening: o } = item;
  return (
    <Animated.View style={{ position: 'absolute', left: 12, right: 12, top: 8, zIndex: 50, transform: [{ translateY: y }] }}>
      <View style={{ backgroundColor: t.brand, borderRadius: 22, padding: 16, paddingRight: 96, gap: 4, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
        {/* BRAND RULE: the lipstick kiss is on every pop-up, for every user. Never remove. */}
        <View style={{ position: 'absolute', right: 10, top: 10, width: 82, height: 82, borderRadius: 41, backgroundColor: '#F7E4E1', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
          <Image source={require('../../assets/kiss-pop.png')} style={{ width: 66, height: 40 }} resizeMode="contain" accessibilityLabel="Lipstick kiss" />
        </View>
        <Text style={{ color: '#F3D9A4', fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>
          JUST FREED UP NEAR YOU{o.discount_pct ? ` · ${o.discount_pct}% OFF` : ''}
        </Text>
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{fmtRange(o.starts_at, o.ends_at, s.timezone)}</Text>
        <Text style={{ color: '#fff', fontSize: 16 }}>{fmtDay(o.starts_at, s.timezone)} · {s.name}</Text>
        <Text style={{ color: '#fff', opacity: 0.8, fontSize: 14 }}>{CATS.find((c) => c[0] === s.category)?.[1]} · {s.city}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <Pressable onPress={onBook} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
            <Text style={{ color: t.brand, fontWeight: '800', fontSize: 16 }}>Grab it, dahling</Text>
          </Pressable>
          <Pressable onPress={onClose} style={({ pressed }) => ({ paddingHorizontal: 16, height: 46, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Text style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>Not now</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}
