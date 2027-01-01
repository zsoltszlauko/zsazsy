import { Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useIsNight } from '../lib/theme';

// The slim Zsazsy bar used on inner pages, with a back button on the right.
const C = {
  night: { bg: '#1A0A0E', line: '#B8893C', logo: '#D9B46A', kicker: '#F3E1DE', title: '#D9B46A', btn: '#D9B46A', btnText: '#1A0A0E' },
  day: { bg: '#F7E4E1', line: '#D9B46A', logo: '#B8893C', kicker: '#8E1B32', title: '#8E1B32', btn: '#8E1B32', btnText: '#FFFFFF' },
};
export default function BrandBar({ onBack, backLabel = 'Back to free times' }) {
  const night = useIsNight();
  const { width } = useWindowDimensions();
  const small = width < 560;
  const c = night ? C.night : C.day;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, borderRadius: 18, backgroundColor: c.bg, borderWidth: 1, borderColor: c.line, paddingHorizontal: small ? 12 : 18, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: small ? 8 : 14 }}>
      <Pressable onPress={onBack} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Image source={require('../../assets/texas.png')} style={{ width: small ? 32 : 40, height: small ? 30 : 38 }} accessibilityLabel="Map of Texas with a kiss" />
        <Text style={{ fontFamily: 'Snell Roundhand', fontSize: small ? 30 : 34, color: c.logo === '#D9B46A' ? '#E2BE6E' : '#A9782A', fontWeight: '900', textShadowColor: c.logo === '#D9B46A' ? '#8A6420' : '#7A5416', textShadowOffset: { width: 0.6, height: 0.6 }, textShadowRadius: 0.6 }}>Zsazsy</Text>
      </Pressable>
      {width >= 760 && <Text style={{ fontFamily: 'Georgia', fontStyle: 'italic', fontSize: 17, color: c.kicker }}>Busy woman by day. <Text style={{ color: c.title, fontWeight: '700', fontStyle: 'normal' }}>Zsazsy by night.</Text></Text>}
      <View style={{ flex: 1 }} />
      <Pressable onPress={onBack} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: c.btn, paddingHorizontal: 16, height: 36, justifyContent: 'center', borderRadius: 18, opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ color: c.btnText, fontWeight: '700', fontSize: 14 }}>‹ {small ? 'Back' : backLabel.replace(/^‹\s*/, '')}</Text>
      </Pressable>
    </View>
  );
}
