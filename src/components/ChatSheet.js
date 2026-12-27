import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { H2, Muted } from './ui';

// Chat between a mama and her salon about one booking. No phone numbers needed.
// New messages appear live and pop up on the other one's phone (when booking/pop-up alerts are on).
export default function ChatSheet({ bookingId, title, subtitle, me, onClose }) {
  const t = useTheme();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState(null);
  const scroll = useRef(null);

  useEffect(() => {
    let alive = true;
    supabase.from('messages').select('id,body,sender_id,created_at').eq('booking_id', bookingId).order('created_at')
      .then(({ data }) => alive && setMsgs(data || []));
    const ch = supabase.channel('chat-' + bookingId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `booking_id=eq.${bookingId}` },
        (p) => setMsgs((m) => (m.some((x) => x.id === p.new.id) ? m : [...m, p.new])))
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [bookingId]);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50); }, [msgs.length]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setSending(true); setErr(null);
    const { data, error } = await supabase.from('messages').insert({ booking_id: bookingId, sender_id: me, body }).select('id,body,sender_id,created_at').single();
    setSending(false);
    if (error) { setErr(error.message); return; }
    setText('');
    setMsgs((m) => (m.some((x) => x.id === data.id) ? m : [...m, data]));
    supabase.functions.invoke('push', { body: { message_id: data.id } }).catch(() => {});
  }

  const time = (d) => new Date(d).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: t.line, gap: 10 }}>
          <View style={{ flex: 1 }}>
            <H2>💬 {title}</H2>
            {!!subtitle && <Muted>{subtitle}</Muted>}
          </View>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12} style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: t.text, fontSize: 18 }}>✕</Text>
          </Pressable>
        </View>
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 8, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          {!msgs.length && <Muted style={{ textAlign: 'center', marginTop: 20 }}>Running late, which door, a question about the service? Ask here, dahling.</Muted>}
          {msgs.map((m) => {
            const mine = m.sender_id === me;
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
                <View style={{ backgroundColor: mine ? t.brand : t.card, borderWidth: mine ? 0 : 1, borderColor: t.line, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ color: mine ? '#fff' : t.text, fontSize: 15 }}>{m.body}</Text>
                </View>
                <Text style={{ color: t.muted, fontSize: 11, marginTop: 2, textAlign: mine ? 'right' : 'left' }}>{time(m.created_at)}</Text>
              </View>
            );
          })}
        </ScrollView>
        {!!err && <Text style={{ color: t.brand, paddingHorizontal: 16 }}>{err}</Text>}
        <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderColor: t.line, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <TextInput value={text} onChangeText={setText} placeholder="Write a message…" placeholderTextColor={t.muted} maxLength={1000} multiline
            onSubmitEditing={send} blurOnSubmit={false}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, borderWidth: 1, borderColor: t.line, backgroundColor: t.card, color: t.text, paddingHorizontal: 14, paddingTop: 11, fontSize: 15 }} />
          <Pressable onPress={send} disabled={sending || !text.trim()} accessibilityRole="button" style={({ pressed }) => ({ height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: t.brand, justifyContent: 'center', opacity: sending || !text.trim() ? 0.5 : pressed ? 0.8 : 1 })}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
