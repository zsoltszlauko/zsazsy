import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';

export function Chip({ label, on, onPress, small }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      style={({ pressed }) => [
        s.chip, small && s.chipSmall,
        { backgroundColor: on ? t.pink : t.card, borderColor: on ? t.pink : t.line, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[s.chipText, small && { fontSize: 14 }, { color: on ? t.pinkText : t.text, fontWeight: on ? '700' : '500' }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
      {children}
    </ScrollView>
  );
}

export function Button({ label, onPress, disabled, kind = 'primary' }) {
  const t = useTheme();
  const primary = kind === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: primary ? t.brand : 'transparent', borderColor: primary ? t.brand : t.line, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[s.btnText, { color: primary ? t.brandText : t.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }) {
  const t = useTheme();
  return <View style={[s.card, { backgroundColor: t.card, borderColor: t.line }, style]}>{children}</View>;
}

export function H1({ children }) {
  const t = useTheme();
  return <Text style={[s.h1, { color: t.text }]}>{children}</Text>;
}

export function H2({ children, style }) {
  const t = useTheme();
  return <Text style={[s.h2, { color: t.text }, style]}>{children}</Text>;
}

export function Muted({ children, style }) {
  const t = useTheme();
  return <Text style={[{ color: t.muted, fontSize: 14, lineHeight: 20 }, style]}>{children}</Text>;
}

const s = StyleSheet.create({
  chip: { paddingHorizontal: 16, height: 40, borderRadius: 20, borderWidth: 1, justifyContent: 'center' },
  chipSmall: { paddingHorizontal: 13, height: 38, borderRadius: 12 },
  chipText: { fontSize: 15 },
  btn: { height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  btnText: { fontSize: 17, fontWeight: '700' },
  card: { borderRadius: 18, borderWidth: 1, padding: 16 },
  h1: { fontSize: 32, fontWeight: '600', fontFamily: 'Georgia', letterSpacing: -0.5 },
  h2: { fontSize: 22, fontWeight: '700', fontFamily: 'Georgia' },
});

// Yes/no question that works on iPhone, Android and in the browser.
export function confirmAsk(title, message, okText, cancelText = 'Cancel') {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) => Alert.alert(title, message, [
    { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
    { text: okText, style: 'destructive', onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
}

export function notify(title, message) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
