import { useState } from 'react';
import { Text, View } from 'react-native';
import { billingState, openBilling, priceText } from '../lib/billing';
import { useTheme } from '../lib/theme';
import { Button, Card, Muted, notify } from './ui';

const fmt = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

// The salon's own payment card: how long it's free, start automatic payment, or manage it.
export default function SalonBilling({ salon, compact }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const b = billingState(salon);
  if (b.phase === 'sample' || b.phase === 'waiting') return null;
  if (compact && b.phase === 'active') return null;
  if (compact && b.phase === 'trial' && (b.hasCard || b.daysLeft > 14)) return null;

  async function go(action) {
    setBusy(true);
    try { await openBilling(action, salon.id); } catch (e) { notify('Payment', e.message); }
    setBusy(false);
  }
  const price = priceText(salon);
  const lines = {
    trial: b.hasCard
      ? [`Free until ${fmt(salon.trial_ends_at)}`, `Your card is saved. ${price} + tax is charged automatically from then on.`]
      : [`Free until ${fmt(salon.trial_ends_at)} · ${b.daysLeft} day${b.daysLeft === 1 ? '' : 's'} left`, `Add your card now and nothing is charged until then. After that ${price} + tax goes automatically, so you never drop off Zsazsy.`],
    active: ['Your subscription is active', `${price} + tax, charged automatically${salon.paid_until ? ` · next on ${fmt(salon.paid_until)}` : ''}.`],
    past_due: ['Your last payment didn’t go through', 'Please update your card so moms keep seeing your free times.'],
    expired: ['Your free months have ended', `Moms can’t see your salon right now. Start your subscription (${price} + tax) to be back on Zsazsy right away.`],
    canceled: ['Your subscription is canceled', `Moms can’t see your salon right now. Start again any time (${price} + tax).`],
  }[b.phase];
  const warn = ['past_due', 'expired', 'canceled'].includes(b.phase);
  const hasSub = b.phase === 'active' || b.phase === 'past_due' || (b.phase === 'trial' && b.hasCard);

  return (
    <Card style={{ gap: 8, borderColor: warn ? t.brand : t.gold }}>
      <Text style={{ color: warn ? t.brand : t.text, fontWeight: '800', fontSize: 16 }}>{lines[0]}</Text>
      <Muted>{lines[1]}</Muted>
      <View style={{ marginTop: 4 }}>
        {hasSub
          ? <Button kind={b.phase === 'past_due' ? undefined : 'secondary'} label={busy ? 'Opening…' : b.phase === 'past_due' ? 'Update card' : 'Manage payment'} onPress={() => go('portal')} disabled={busy} />
          : <Button label={busy ? 'Opening…' : b.phase === 'trial' ? 'Add card for automatic payment' : 'Start my subscription'} onPress={() => go('checkout')} disabled={busy} />}
      </View>
      <Muted style={{ fontSize: 12 }}>Secure card payment by Stripe. Cancel any time.</Muted>
    </Card>
  );
}
