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

async function sendTo(subs: { endpoint: string; p256dh: string; auth: string }[], payload: string) {
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 }); sent++; }
    catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint); }
  }));
  return sent;
}

// The salon owner's phone: a new booking, or a client freeing up her slot. Each booking is announced once.
async function bookingAlert(id: string, cancelled: boolean) {
  const col = cancelled ? 'salon_cancel_pushed_at' : 'salon_pushed_at';
  let q = db.from('bookings').update({ [col]: new Date().toISOString() }).eq('id', id).is(col, null);
  q = cancelled ? q.eq('status', 'cancelled') : q.neq('status', 'cancelled');
  const { data: b } = await q.select('id,starts_at,salon_id,client_id,services(name),salons(name,owner_id,timezone)').maybeSingle();
  if (!b) return { sent: 0 };
  const salon = (b as any).salons, svc = (b as any).services;
  const { data: who } = await db.from('profiles').select('name').eq('id', b.client_id).maybeSingle();
  const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth').eq('user_id', salon.owner_id);
  if (!subs?.length) return { sent: 0 };
  const tz = salon.timezone || 'America/Chicago';
  const at = new Date(b.starts_at);
  const day = at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz });
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const name = (who?.name || 'A mama').split(' ')[0];
  const payload = JSON.stringify(cancelled
    ? { title: '↩︎ Slot freed up', body: `${name} canceled ${svc?.name || 'her visit'}, ${day} ${time}. We're offering it to moms nearby.`, url: 'https://zsazsy.com/', tag: `zsb-${b.id}-c` }
    : { title: '💋 New booking!', body: `${name} booked ${svc?.name || 'a visit'}, ${day} ${time}.`, url: 'https://zsazsy.com/', tag: `zsb-${b.id}` });
  return { sent: await sendTo(subs, payload) };
}

// A chat message between a mama and her salon pops up on the other one's phone. Each message once.
async function messageAlert(id: string) {
  const { data: m } = await db.from('messages').update({ pushed_at: new Date().toISOString() }).eq('id', id).is('pushed_at', null)
    .select('id,body,sender_id,booking_id').maybeSingle();
  if (!m) return { sent: 0 };
  const { data: b } = await db.from('bookings').select('client_id,salons(name,owner_id)').eq('id', m.booking_id).maybeSingle();
  if (!b) return { sent: 0 };
  const salon = (b as any).salons;
  const fromSalon = m.sender_id === salon.owner_id;
  const to = fromSalon ? b.client_id : salon.owner_id;
  const { data: who } = await db.from('profiles').select('name').eq('id', m.sender_id).maybeSingle();
  const name = fromSalon ? salon.name : (who?.name || 'A mama').split(' ')[0];
  const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth').eq('user_id', to);
  if (!subs?.length) return { sent: 0 };
  const text = m.body.length > 110 ? m.body.slice(0, 107) + '…' : m.body;
  return { sent: await sendTo(subs, JSON.stringify({ title: `💬 ${name}`, body: text, url: 'https://zsazsy.com/', tag: `zsm-${m.booking_id}` })) };
}

// Admins' phones: a new mama on the first-dibs list, or a new salon, with the running totals. Each one once.
async function adminAlert(id: string, kind: 'mom' | 'salon') {
  const table = kind === 'salon' ? 'salons' : 'alerts';
  const recent = new Date(Date.now() - 30 * 60000).toISOString();
  const { data: row } = await db.from(table).update({ admin_pushed_at: new Date().toISOString() }).eq('id', id).is('admin_pushed_at', null).gt('created_at', recent)
    .select(kind === 'salon' ? 'id,name,category,city,is_sample' : 'id,user_id,categories,cities').maybeSingle();
  if (!row || (row as any).is_sample) return { sent: 0 };
  const [{ count: moms }, { count: salons }, { data: admins }] = await Promise.all([
    db.from('alerts').select('id', { count: 'exact', head: true }),
    db.from('salons').select('id', { count: 'exact', head: true }).eq('is_sample', false),
    db.from('profiles').select('id').eq('role', 'admin'),
  ]);
  const ids = (admins || []).map((a) => a.id);
  if (!ids.length) return { sent: 0 };
  const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth').in('user_id', ids);
  if (!subs?.length) return { sent: 0 };
  let title = '', text = '';
  if (kind === 'salon') {
    const r = row as any;
    title = '✂︎ New salon signed up!';
    text = `${r.name} · ${LABEL[r.category] || r.category} · ${r.city}. Now ${salons} salon${salons === 1 ? '' : 's'} · ${moms} mom${moms === 1 ? '' : 's'}.`;
  } else {
    const r = row as any;
    const { data: p } = await db.from('profiles').select('name').eq('id', r.user_id).maybeSingle();
    title = '💋 New mama signed up!';
    text = `${(p?.name || 'A mama').split(' ')[0]}${r.cities?.length ? ' · ' + r.cities.join(', ') : ''}. Now ${moms} mom${moms === 1 ? '' : 's'} · ${salons} salon${salons === 1 ? '' : 's'}.`;
  }
  return { sent: await sendTo(subs, JSON.stringify({ title, body: text, url: 'https://zsazsy.com/', tag: `zsa-${id}` })) };
}


// Does a free time fall in one of the mom's "when I'm free" picks? No picks = any time.
function fitsTime(times: string[] | null, startsAt: string, tz: string) {
  if (!times?.length) return true;
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(new Date(startsAt));
  const wd = parts.find((p) => p.type === 'weekday')?.value || '';
  const h = Number(parts.find((p) => p.type === 'hour')?.value) % 24;
  const weekend = wd === 'Sat' || wd === 'Sun';
  return times.some((t) =>
    (t === 'weekend' && weekend) ||
    (t === 'school' && !weekend && h >= 8 && h < 15) ||
    (t === 'morning' && h < 12) ||
    (t === 'evening' && h >= 17));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const k = await keys();
    if (req.method === 'GET') return json({ publicKey: k.publicKey });
    const body = await req.json().catch(() => ({}));
    webpush.setVapidDetails('mailto:hello@zsazsy.com', k.publicKey, k.privateKey);
    if (body.booking_id) return json(await bookingAlert(String(body.booking_id), !!body.cancelled));
    if (body.message_id) return json(await messageAlert(String(body.message_id)));
    if (body.new_signup) return json(await adminAlert(String(body.new_signup), body.kind === 'salon' ? 'salon' : 'mom'));
    const { salon_id } = body;
    if (!salon_id || typeof salon_id !== 'string') return json({ error: 'salon_id needed' }, 400);

    const { data: salon } = await db.from('salons').select('id,name,category,city,timezone,approved,is_sample').eq('id', salon_id).maybeSingle();
    if (!salon || !salon.approved) return json({ sent: 0 });
    // Claim the new free times first, so two calls never announce the same one twice.
    const { data: opens } = await db.from('openings').update({ pushed_at: new Date().toISOString() })
      .eq('salon_id', salon_id).is('pushed_at', null).gt('starts_at', new Date().toISOString()).select('id,starts_at,ends_at,note,discount_pct');
    if (!opens?.length) return json({ sent: 0 });

    const { data: subs } = await db.from('push_subs').select('endpoint,p256dh,auth,user_id');
    if (!subs?.length) return json({ sent: 0 });
    const { data: alerts } = await db.from('alerts').select('user_id,categories,cities,times,active').in('user_id', [...new Set(subs.map((s) => s.user_id))]);
    const pref = new Map((alerts || []).map((a) => [a.user_id, a]));
    const wants = (uid: string) => {
      const a = pref.get(uid);
      if (!a) return true;
      if (!a.active) return false;
      return (!a.categories?.length || a.categories.includes(salon.category)) && (!a.cities?.length || a.cities.includes(salon.city))
        && opens.some((x) => fitsTime(a.times, x.starts_at, salon.timezone || 'America/Chicago'));
    };

    const o = opens[0];
    const more = opens.length > 1 ? ` (+${opens.length - 1} more)` : '';
    const payload = JSON.stringify({
      title: `💋 A spot just opened for you!`,
      body: `${salon.name} · ${LABEL[salon.category] || 'Beauty'} · ${when(o.starts_at, o.ends_at, salon.timezone || 'America/Chicago')}${o.discount_pct ? ` · ${o.discount_pct}% off` : ''}${more}. Want it? Tap to book.`,
      url: `https://zsazsy.com/?open=${o.id}`,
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
