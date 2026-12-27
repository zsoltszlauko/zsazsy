import { Linking, Platform } from 'react-native';
import { supabase } from './supabase';
import { PRICES } from './pricing';

const DAY = 86400e3;

// Where a salon stands with paying: still free, paying, behind, or not paying after the free months.
export function billingState(s, now = Date.now()) {
  if (s.is_sample) return { phase: 'sample', live: true };
  if (!s.approved || !s.trial_ends_at) return { phase: 'waiting', live: false };
  const end = new Date(s.trial_ends_at).getTime();
  if (s.sub_status === 'active') return { phase: 'active', live: true };
  if (s.sub_status === 'past_due') return { phase: 'past_due', live: true };
  if (end > now) return { phase: 'trial', live: true, daysLeft: Math.ceil((end - now) / DAY), hasCard: !!s.stripe_subscription_id };
  if (s.sub_status === 'canceled' && s.paid_until) return { phase: 'canceled', live: false };
  return { phase: 'expired', live: false };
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
