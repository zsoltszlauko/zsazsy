// Puts a salon's pin on the map at its real street address.
// POST { salon_id } with the owner's (or an admin's) sign-in. Looks the address up on OpenStreetMap
// and saves lat/lng, only if the result lies near the salon's city (otherwise the city pin stays).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const km = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r * Math.cos(((a + c) / 2) * r);
  return 6371 * Math.sqrt(x * x + y * y);
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const jwt = (req.headers.get('Authorization') || '').slice(7);
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: 'sign in first' }, 401);
    const { salon_id } = await req.json().catch(() => ({}));
    const { data: s } = await db.from('salons').select('id,owner_id,address,city').eq('id', salon_id).maybeSingle();
    if (!s) return json({ error: 'no such salon' }, 404);
    const { data: me } = await db.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
    if (s.owner_id !== u.user.id && me?.role !== 'admin') return json({ error: 'not your salon' }, 403);
    const { data: city } = await db.from('cities').select('lat,lng,state').eq('name', s.city).maybeSingle();
    const state = city?.state || 'TX';
    const q = `${s.address || ''}, ${s.city}, ${state}, USA`;
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': 'Zsazsy/1.0 (hello@zsazsy.com)', 'Accept-Language': 'en' } });
    const hits = await r.json().catch(() => []);
    const hit = Array.isArray(hits) ? hits[0] : null;
    if (!hit) return json({ found: false });
    const lat = Number(hit.lat), lng = Number(hit.lon);
    if (city && km(lat, lng, city.lat, city.lng) > 40) return json({ found: false, reason: 'too far from the city' });
    await db.from('salons').update({ lat, lng }).eq('id', s.id);
    return json({ found: true, lat, lng });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
