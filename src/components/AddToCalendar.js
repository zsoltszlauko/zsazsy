import { Pressable, Text, View } from 'react-native';
import { downloadIcs, openGoogleCalendar } from '../lib/calendar';
import { useTheme } from '../lib/theme';

// Two buttons: Google Calendar, and Apple Calendar (works with Outlook and others too).
export default function AddToCalendar({ booking, compact }) {
  const t = useTheme();
  const btn = { flex: 1, height: compact ? 38 : 46, borderRadius: 23, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' };
  const txt = { color: t.text, fontWeight: '600', fontSize: compact ? 14 : 15 };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable onPress={() => openGoogleCalendar(booking)} style={({ pressed }) => [btn, { opacity: pressed ? 0.7 : 1 }]}><Text style={txt}>＋ Google Calendar</Text></Pressable>
      <Pressable onPress={() => downloadIcs(booking)} style={({ pressed }) => [btn, { opacity: pressed ? 0.7 : 1 }]}><Text style={txt}>＋ Apple Calendar</Text></Pressable>
    </View>
  );
}
