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

// Looks a city up on OpenStreetMap to get its map position (used only by the admin when adding a city).
export async function lookUpCity(name, state) {
  const q = encodeURIComponent(`${name}, ${state}, USA`);
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${q}`, { headers: { Accept: 'application/json' } });
  const j = await r.json();
  if (!j?.length) return null;
  return { lat: parseFloat(j[0].lat), lng: parseFloat(j[0].lon), label: j[0].display_name };
}

export const TIMEZONES = [
  ['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'],
  ['America/Phoenix', 'Arizona'], ['America/Los_Angeles', 'Pacific'],
];
