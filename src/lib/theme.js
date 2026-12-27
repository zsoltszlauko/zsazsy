import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Mama by day, Zsazsy by night: light from 6 AM, dark from 6 PM, by the visitor's own clock.
// For testing, add ?day or ?night to the web address.
const light = {
  bg: '#FBF5F2', bg2: '#F3E9E5', card: '#FFFFFF', text: '#1A0F11', body: '#4A3A3D', muted: '#8A7A7D',
  line: '#EADDD8', brand: '#8E1B32', brandText: '#FFFFFF', pink: '#F3C7C9', pinkText: '#8E1B32', gold: '#B8893C',
};
const dark = {
  bg: '#140A0C', bg2: '#1F1215', card: '#26171A', text: '#FBF1EE', body: '#E3D3D0', muted: '#A8969A',
  line: '#3A2629', brand: '#C2344F', brandText: '#FFFFFF', pink: '#5A2230', pinkText: '#FFD3D8', gold: '#D9B46A',
};

const forced = Platform.OS === 'web' && typeof window !== 'undefined'
  ? (/[?&]night\b/.test(window.location.search) ? true : /[?&]day\b/.test(window.location.search) ? false : null)
  : null;
const nightNow = () => (forced !== null ? forced : ((h) => h >= 18 || h < 6)(new Date().getHours()));

export function useIsNight() {
  const [night, setNight] = useState(nightNow);
  useEffect(() => {
    const id = setInterval(() => setNight(nightNow()), 60000);
    return () => clearInterval(id);
  }, []);
  return night;
}

export function useTheme() {
  return useIsNight() ? dark : light;
}

export const CATS = [
  ['all', 'All'], ['nails', 'Nails'], ['hair', 'Hair'], ['barber', 'Barber'], ['skin', 'Skincare'], ['lash', 'Lashes & brows'], ['massage', 'Massage'],
];
export const CATCOL = { nails: '#C2344F', hair: '#7A4A9E', barber: '#2E4A6B', skin: '#2E7D5B', lash: '#9A6A1E', massage: '#3F7F86' };
export const SOURCES = ['Instagram', 'TikTok', 'Facebook group', 'Google', 'Friend', 'Salon flyer', 'Other'];
export const money = (cents) => '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
