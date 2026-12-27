// Web push for freed-up times.
// GET  → { publicKey } so a browser can subscribe.
// POST { salon_id } → sends a pop-up for that salon's new, not-yet-announced free times
//   to moms whose first-dibs choices match (category + city; no choices = everything).
// The signing keys are made once and kept in server_config, which only the server can read.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function keys() {
  const { data } = await db.from('server_config').select('value').eq('key', 'vapid').maybeSingle();
  if (data) return data.value as { publicKey: string; privateKey: string };
  const k = webpush.generateVAPIDKeys();
  await db.from('server_config').upsert({ key: 'vapid', value: k }, { onConflict: 'key', ignoreDuplicates: true });
  const again = await db.from('server_config').select('value').eq('key', 'vapid').single();
  return again.data!.value as { publicKey: string; privateKey: string };
}

const LABEL: Record<string, string> = { nails: 'nails', hair: 'hair', barber: 'a cut', skin: 'skincare', lash: 'lashes & brows', massage: 'a massage' };

function when(startsAt: string, endsAt: string, tz: string) {
  const f = (d: string) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz }).replace(':00', '');
  const day = new Date(startsAt).toLocaleDateString('en-US', { weekday: 'long', timeZone: tz });
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', timeZone: tz });
  return `${day === today ? 'today' : day} ${f(startsAt)}–${f(endsAt)}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const k = await keys();
    if (req.method === 'GET') return json({ publicKey: k.publicKey });
    const { salon_id } = await req.json().catch(() => ({}));
    if (!salon_id || typeof salon_id !== 'string') return json({ error: 'salon_id needed' }, 400);

    const { data: salon } = await db.from('salons').select('id,name,category,city,timezone,approved,is_sample').eq('id', salon_id).maybeSingle();
    if (!salon || !salon.approved) return json({ sent: 0 });
    // Claim the new free times first, so two calls never announce the same one twice.
    const { data: opens } = await db.from('openings').update({ pushed_at: new Date().toISOString() })
      .eq('salon_id', salon_id).is('pushed_at', null).gt('starts_at', new Date().toISOString()).select('id,starts_at,ends_at,note,discount_pct');
    if (!opens?.length) return json({ sent: 0 });

    const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth,user_id');
    if (!subs?.length) return json({ sent: 0 });
    const { data: alerts } = await db.from('alerts').select('user_id,categories,cities,active').in('user_id', [...new Set(subs.map((s) => s.user_id))]);
    const pref = new Map((alerts || []).map((a) => [a.user_id, a]));
    const wants = (uid: string) => {
      const a = pref.get(uid);
      if (!a) return true;
      if (!a.active) return false;
      return (!a.categories?.length || a.categories.includes(salon.category)) && (!a.cities?.length || a.cities.includes(salon.city));
    };

    webpush.setVapidDetails('mailto:hello@zsazsy.com', k.publicKey, k.privateKey);
    const o = opens[0];
    const more = opens.length > 1 ? ` (+${opens.length - 1} more)` : '';
    const payload = JSON.stringify({
      title: `💋 Free time at ${salon.name}`,
      body: `${when(o.starts_at, o.ends_at, salon.timezone || 'America/Chicago')} for ${LABEL[salon.category] || 'you'}${o.discount_pct ? ` · ${o.discount_pct}% off` : ''}${more}. Tap to grab it!`,
      url: 'https://zsazsy.com/',
      tag: `zs-${o.id}`,
    });
    let sent = 0;
    await Promise.all(subs.filter((s) => wants(s.user_id)).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint); // phone unsubscribed
      }
    }));
    return json({ sent });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
