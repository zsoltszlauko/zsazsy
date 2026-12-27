import { useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { ZELLE, billingState, openBilling, priceAmount, priceText, zelleMemo } from '../lib/billing';
import { useTheme } from '../lib/theme';
import { Button, Card, Muted, notify } from './ui';
import { AUTO_PAY } from '../lib/pricing';

const fmt = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const QR = require('../../assets/zelle-qr.png');

// The salon's own payment card: how long it's free, and how it pays — automatically (bank account or card) or by Zelle.
export default function SalonBilling({ salon, compact, onChanged }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [choose, setChoose] = useState(false);
  const b = billingState(salon);
  if (b.phase === 'sample' || b.phase === 'waiting') return null;
  const zelle = salon.pay_method === 'zelle' || (!AUTO_PAY && !salon.stripe_subscription_id);
  const hasStripe = !zelle && (b.phase === 'active' || b.phase === 'past_due' || (b.phase === 'trial' && b.hasCard));
  // On the salon's day view: always say how long it's free and what comes after; louder in the last 14 days.
  if (compact && b.phase === 'trial') {
    const soon = b.daysLeft <= 14;
    return (
      <View style={{ borderRadius: 14, borderWidth: soon ? 2 : 1, borderColor: soon ? t.brand : t.gold, backgroundColor: soon ? t.pink : t.card, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}>
        <Text style={{ color: soon ? t.pinkText : t.text, fontWeight: '800', fontSize: 15 }}>
          {soon ? '⏰ ' : '🎁 '}Free until {fmt(salon.trial_ends_at)} · {b.daysLeft} day{b.daysLeft === 1 ? '' : 's'} left
        </Text>
        <Text style={{ color: soon ? t.pinkText : t.muted, fontSize: 14 }}>
          Then {priceText(salon)} + tax{salon.is_founding ? ', your founding price for as long as you stay' : ''}. {soon ? 'Open Details to choose how you’ll pay.' : 'We’ll remind you before it starts.'}
        </Text>
      </View>
    );
  }
  if (compact && (b.phase === 'active' || hasStripe || zelle) && b.phase !== 'past_due') return null;

  async function go(action) {
    setBusy(true);
    try { await openBilling(action, salon.id); } catch (e) { notify('Payment', e.message); }
    setBusy(false);
  }
  async function pickZelle() {
    const { error } = await supabase.from('salons').update({ pay_method: 'zelle' }).eq('id', salon.id);
    if (error) notify('Couldn’t change', error.message); else { setChoose(false); onChanged?.(); }
  }
  const price = priceText(salon);
  const due = salon.paid_until && new Date(salon.paid_until) > new Date(salon.trial_ends_at) ? salon.paid_until : salon.trial_ends_at;
  const head = {
    trial: `Free until ${fmt(salon.trial_ends_at)} · ${b.daysLeft} day${b.daysLeft === 1 ? '' : 's'} left`,
    active: zelle ? `Paid until ${fmt(salon.paid_until)}` : 'Your subscription is active',
    past_due: zelle ? `Payment due since ${fmt(due)}` : 'Your last payment didn’t go through',
    expired: 'Your free months have ended',
    canceled: 'Your subscription has ended',
  }[b.phase];
  const warn = ['past_due', 'expired', 'canceled'].includes(b.phase);
  const hidden = b.phase === 'expired' || b.phase === 'canceled';

  // Already paying automatically through Stripe
  if (hasStripe && !choose) {
    return (
      <Card style={{ gap: 8, borderColor: warn ? t.brand : t.gold }}>
        <Text style={{ color: warn ? t.brand : t.text, fontWeight: '800', fontSize: 16 }}>{head}</Text>
        <Muted>{b.phase === 'past_due' ? 'Please update your payment so moms keep seeing your free times.' : `${price} + tax, paid automatically${salon.paid_until && b.phase === 'active' ? ` · next on ${fmt(salon.paid_until)}` : b.phase === 'trial' ? ` from ${fmt(salon.trial_ends_at)}` : ''}.`}</Muted>
        <Button kind={b.phase === 'past_due' ? undefined : 'secondary'} label={busy ? 'Opening…' : b.phase === 'past_due' ? 'Update payment' : 'Manage payment'} onPress={() => go('portal')} disabled={busy} />
      </Card>
    );
  }

  // Paying by Zelle
  if (zelle && !choose) {
    return (
      <Card style={{ gap: 10, borderColor: warn ? t.brand : t.gold }}>
        <Text style={{ color: warn ? t.brand : t.text, fontWeight: '800', fontSize: 16 }}>{head}</Text>
        {hidden && <Muted>Moms can’t see your salon right now. Send your payment and you’re back as soon as we see it.</Muted>}
        <Text style={{ color: t.text, fontSize: 15 }}>
          Send <Text style={{ fontWeight: '800' }}>${priceAmount(salon)}</Text> {salon.billing === 'yearly' ? 'once a year' : 'each month'} by Zelle{b.phase === 'trial' ? `, first on ${fmt(salon.trial_ends_at)}` : ''}.
        </Text>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 4 }}>
          <Image source={QR} style={{ width: 180, height: 180, borderRadius: 8 }} accessibilityLabel="Zelle QR code" />
          <Text style={{ color: t.text, fontWeight: '700' }}>{ZELLE.name}</Text>
          <Text selectable style={{ color: t.text }}>{ZELLE.email}</Text>
        </View>
        <View style={{ backgroundColor: t.bg, borderRadius: 10, padding: 10, gap: 2 }}>
          <Muted style={{ fontSize: 13 }}>Write this in the memo, so we know it’s you:</Muted>
          <Text selectable style={{ color: t.brand, fontWeight: '800', fontSize: 18, letterSpacing: 1 }}>{zelleMemo(salon)}</Text>
        </View>
        <Muted style={{ fontSize: 13 }}>Tip: in your bank app, set this up as a recurring {salon.billing === 'yearly' ? 'yearly' : 'monthly'} Zelle payment, so you never have to think about it. Scan the code with your bank app, or send to the email above.</Muted>
        {AUTO_PAY && <Pressable onPress={() => setChoose(true)}><Text style={{ color: t.brand, fontWeight: '700' }}>Switch to automatic payment</Text></Pressable>}
      </Card>
    );
  }

  // Choose how to pay
  const Option = ({ title, sub, tag, onPress }) => (
    <Pressable onPress={onPress} disabled={busy} style={({ pressed }) => ({ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.bg, gap: 3, opacity: pressed || busy ? 0.7 : 1 })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: t.text, fontWeight: '800', fontSize: 16 }}>{title}</Text>
        {tag && <Text style={{ color: t.brand, fontWeight: '800', fontSize: 12 }}>{tag}</Text>}
      </View>
      <Text style={{ color: t.muted, fontSize: 14 }}>{sub}</Text>
    </Pressable>
  );
  return (
    <Card style={{ gap: 10, borderColor: warn ? t.brand : t.gold }}>
      <Text style={{ color: warn ? t.brand : t.text, fontWeight: '800', fontSize: 16 }}>{head}</Text>
      <Muted>{hidden ? `Moms can’t see your salon right now. Pick how to pay ${price} + tax and you’re back right away.` : `After that it’s ${price} + tax. Pick how you’d like to pay. Nothing is charged before ${fmt(salon.trial_ends_at)}.`}</Muted>
      <Option title="Automatic" tag="EASIEST" sub="From your bank account or card, every month by itself. Secure, by Stripe. Cancel any time." onPress={() => go('checkout')} />
      <Option title="Zelle" tag="NO FEES" sub="Send it yourself each month, or set up a recurring Zelle payment in your bank app." onPress={pickZelle} />
      {choose && <Pressable onPress={() => setChoose(false)}><Text style={{ color: t.muted, textAlign: 'center' }}>Keep my current payment</Text></Pressable>}
    </Card>
  );
}
