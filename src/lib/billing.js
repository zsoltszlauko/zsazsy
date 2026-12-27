import { Linking, Platform } from 'react-native';
import { supabase } from './supabase';
import { AUTO_PAY, PRICES } from './pricing';

const DAY = 86400e3;

// Where a salon stands with paying: still free, paying, behind, or not paying after the free months.
export function billingState(s, now = Date.now()) {
  if (s.is_sample) return { phase: 'sample', live: true };
  if (!s.approved || !s.trial_ends_at) return { phase: 'waiting', live: false };
  const end = new Date(s.trial_ends_at).getTime();
  if ((s.pay_method === 'zelle' || (!AUTO_PAY && !s.stripe_subscription_id)) && s.sub_status !== 'canceled') {
    const paid = s.paid_until ? new Date(s.paid_until).getTime() : 0;
    if (paid > now) return { phase: 'active', live: true, zelle: true };
    if (end > now) return { phase: 'trial', live: true, daysLeft: Math.ceil((end - now) / DAY), zelle: true };
    const due = Math.max(paid, end);
    if (now - due < 5 * DAY) return { phase: 'past_due', live: true, zelle: true }; // 5 days to pay
    return { phase: paid ? 'canceled' : 'expired', live: false, zelle: true };
  }
  if (s.sub_status === 'active') return { phase: 'active', live: true };
  if (s.sub_status === 'past_due') return { phase: 'past_due', live: true };
  if (end > now) return { phase: 'trial', live: true, daysLeft: Math.ceil((end - now) / DAY), hasCard: !!s.stripe_subscription_id };
  if (s.sub_status === 'canceled' && s.paid_until) return { phase: 'canceled', live: false };
  return { phase: 'expired', live: false };
}

export const ZELLE = { name: 'GOLDEN4 LLC', email: 'dohanypalota@gmail.com' };
export const zelleMemo = (s) => 'ZS-' + s.id.replace(/-/g, '').slice(0, 5).toUpperCase();
export function priceAmount(s) {
  const tier = s.is_founding ? 'founding' : 'regular';
  return s.billing === 'yearly' ? PRICES[tier].yearly : PRICES[tier].monthly;
}

export function priceText(s) {
  const tier = s.is_founding ? 'founding' : 'regular';
  return s.billing === 'yearly' ? `$${PRICES[tier].yearly}/year` : `$${PRICES[tier].monthly}/month`;
}

// Opens Stripe's card page (start paying) or billing page (change card, cancel).
export async function openBilling(action, salonId) {
  const { data, error } = await supabase.functions.invoke('billing', { body: { action, salon_id: salonId } });
  if (error) {
    let msg = error.message;
    try { const b = await error.context?.json?.(); if (b?.error) msg = b.error; } catch {}
    throw new Error(msg);
  }
  if (!data?.url) throw new Error(data?.error || 'Something went wrong.');
  if (Platform.OS === 'web') window.location.href = data.url; else Linking.openURL(data.url);
}
