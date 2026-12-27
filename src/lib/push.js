import { Platform } from 'react-native';
import { supabase } from './supabase';

// Phone pop-ups for freed-up times (website). Android: works in the browser.
// iPhone: works once the site is on the Home Screen (iOS 16.4+).
const web = Platform.OS === 'web' && typeof window !== 'undefined';
export const isIOS = web && /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isStandalone = web && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
export const pushSupported = web && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const needsHomeScreen = isIOS && !isStandalone;

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function pushState() {
  if (!pushSupported) return needsHomeScreen ? 'homescreen' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? 'on' : 'off';
}

export async function turnOnPush(userId) {
  if (!userId) throw new Error('Sign up first, dahling.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const { data, error } = await supabase.functions.invoke('push', { method: 'GET' });
  if (error || !data?.publicKey) throw new Error('Pop-ups aren’t available right now.');
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.publicKey) });
  const j = sub.toJSON();
  const { error: e2 } = await supabase.from('push_subs').upsert({ endpoint: j.endpoint, user_id: userId, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' });
  if (e2) throw new Error(e2.message);
  return 'on';
}

// Tell the salon owner's phone about a booking (or a cancellation). Announced once per booking.
export function alertSalon(bookingId, cancelled = false) {
  if (!bookingId) return;
  supabase.functions.invoke('push', { body: { booking_id: bookingId, cancelled } }).catch(() => {});
}

// Tell the admins' phones about a new sign-up ('mom' = first-dibs list, 'salon'). Announced once.
export function alertAdmins(id, kind) {
  if (!id) return;
  supabase.functions.invoke('push', { body: { new_signup: id, kind } }).catch(() => {});
}

// Tell moms about a salon's new free times (safe to call often: each time is announced once).
export function announceFreeTimes(salonId) {
  if (!salonId) return;
  supabase.functions.invoke('push', { body: { salon_id: salonId } }).catch(() => {});
}
