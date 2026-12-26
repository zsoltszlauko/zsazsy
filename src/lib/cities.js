import { useEffect, useState } from 'react';
import { supabase } from './supabase';

// The cities Zsazsy runs in. The admin adds and switches them on or off on the admin page.
// Loaded once and shared by every screen; reloadCities() refreshes them everywhere.
const FALLBACK = [
  { name: 'Frisco', state: 'TX', lat: 33.1507, lng: -96.8236, timezone: 'America/Chicago', active: true },
  { name: 'McKinney', state: 'TX', lat: 33.1976, lng: -96.6153, timezone: 'America/Chicago', active: true },
  { name: 'Plano', state: 'TX', lat: 33.0198, lng: -96.6989, timezone: 'America/Chicago', active: true },
];
let all = null;
const listeners = new Set();

export async function reloadCities() {
  const { data, error } = await supabase.from('cities').select('*').order('created_at');
  if (!error && data) all = data;
  else if (!all) all = FALLBACK;
  listeners.forEach((f) => f(all));
  return all;
}

// Active cities for everyone; with includeOff, the admin also gets switched-off ones.
export function useCities(includeOff = false) {
  const [list, setList] = useState(all || FALLBACK);
  useEffect(() => {
    listeners.add(setList);
    if (!all) reloadCities(); else setList(all);
    return () => listeners.delete(setList);
  }, []);
  return includeOff ? list : list.filter((c) => c.active);
}

export const cityByName = (list, name) => list.find((c) => c.name === name);

// "Frisco, McKinney and Plano"
export function joinNames(list) {
  const n = list.map((c) => c.name);
  return n.length <= 1 ? (n[0] || '') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

// A map area that fits the given cities, with some room around them.
export function regionFor(list) {
  if (!list.length) return { latitude: 33.105, longitude: -96.74, latitudeDelta: 0.24, longitudeDelta: 0.24 };
  const la = list.map((c) => c.lat), ln = list.map((c) => c.lng);
  const minLa = Math.min(...la), maxLa = Math.max(...la), minLn = Math.min(...ln), maxLn = Math.max(...ln);
  return {
    latitude: (minLa + maxLa) / 2, longitude: (minLn + maxLn) / 2,
    latitudeDelta: Math.max(0.24, (maxLa - minLa) * 1.6), longitudeDelta: Math.max(0.24, (maxLn - minLn) * 1.6),
  };
}

const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

// Looks a US city up (Open-Meteo's free place search) to get its map position and time zone.
// Used only by the admin when adding a city.
export async function lookUpCity(name, state) {
  const st = STATES[state.trim().toUpperCase()];
  if (!st) throw new Error('Use the two-letter state code, like TX or FL.');
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=${encodeURIComponent(name.trim())}`);
  const j = await r.json();
  const hit = (j.results || []).find((x) => x.country_code === 'US' && x.admin1 === st);
  if (!hit) return null;
  return { lat: hit.latitude, lng: hit.longitude, timezone: hit.timezone, label: [hit.name, hit.admin2 && `${hit.admin2} County`, hit.admin1].filter(Boolean).join(', ') };
}

export const TIMEZONES = [
  ['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'],
  ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'],
];
