// The map on the website: a real street map (Leaflet + OpenStreetMap), styled in Zsazsy's colours.
// Only used on the web; the phone app keeps its own native map.
import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CATCOL } from '../lib/theme';

const CDN = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
let loading = null;

function loadLeaflet() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.L) return Promise.resolve(window.L);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = CDN + 'leaflet.css';
    document.head.appendChild(css);
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
    const js = document.createElement('script');
    js.src = CDN + 'leaflet.js';
    js.onload = () => resolve(window.L);
    js.onerror = () => { loading = null; reject(new Error('map failed to load')); };
    document.head.appendChild(js);
  });
  return loading;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default function WebMap({ cityList, salons = [], counts = {}, sel, onPick, dark, height = 340 }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onPick);
  pick.current = onPick;
  const drawRef = useRef(null);
  const fitKey = useRef('');

  // Create the map once.
  useEffect(() => {
    let off = false;
    loadLeaflet().then((L) => {
      if (off || !box.current || map.current) return;
      const m = L.map(box.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, tap: true, zoomSnap: 0.25, zoomDelta: 0.5 });
      L.control.zoom({ position: 'bottomright' }).addTo(m);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, subdomains: 'abc', className: 'zs-tiles',
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(m);
      m.attributionControl.setPrefix(false);
      m.on('click', () => m.scrollWheelZoom.enable());
      m.on('mouseout', () => m.scrollWheelZoom.disable());
      layer.current = L.layerGroup().addTo(m);
      map.current = m;
      drawRef.current && drawRef.current();
      setTimeout(() => { if (!map.current) return; m.invalidateSize(); fitKey.current = ''; drawRef.current && drawRef.current(); }, 80);
    }).catch(() => !off && setFailed(true));
    return () => { off = true; if (map.current) { map.current.remove(); map.current = null; } };
  }, []);

  // Redraw pins whenever the salons, filters or selection change.
  useEffect(() => { draw(); }, [salons, counts, sel, cityList]);

  drawRef.current = draw;
  function draw() {
    const L = window.L, m = map.current;
    if (!L || !m) return;
    layer.current.clearLayers();
    const pts = [];
    cityList.forEach((c) => {
      pts.push([c.lat, c.lng]);
      L.marker([c.lat, c.lng], {
        interactive: false, keyboard: false, zIndexOffset: -1000,
        icon: L.divIcon({ className: 'zs-city', html: `<span>${esc(c.name)}</span>`, iconSize: null }),
      }).addTo(layer.current);
    });
    salons.forEach((s) => {
      if (s.lat == null || s.lng == null) return;
      pts.push([s.lat, s.lng]);
      const n = (counts[s.id] || []).length;
      const col = n ? (CATCOL[s.category] || '#8E1B32') : '#9A8E8A';
      const on = sel === s.id;
      const icon = L.divIcon({
        className: 'zs-pin-wrap',
        html: `<div class="zs-pin${on ? ' on' : ''}" style="--c:${col}"><b>${n}</b></div>`,
        iconSize: [40, 48], iconAnchor: [20, 46],
      });
      const mk = L.marker([s.lat, s.lng], { icon, title: s.name, riseOnHover: true, zIndexOffset: on ? 1000 : 0 }).addTo(layer.current);
      mk.bindTooltip(`<strong>${esc(s.name)}</strong><br>${n ? `${n} free time${n > 1 ? 's' : ''}` : 'Fully booked'}`, { direction: 'top', offset: [0, -44], className: 'zs-tip' });
      mk.on('click', () => pick.current && pick.current(s.id));
    });
    const key = pts.map((p) => p.join(',')).join('|');
    if (key === fitKey.current) return; // only re-frame when what is shown changes, not on a tap
    fitKey.current = key;
    if (pts.length) m.fitBounds(L.latLngBounds(pts).pad(0.12), { maxZoom: 13.5, animate: false, paddingTopLeft: [40, 40], paddingBottomRight: [40, 50] });
    else m.setView([33.105, -96.74], 11);
  }

  if (failed) return null;
  return (
    <View style={{ height, position: 'relative' }}>
      <View ref={box} style={[StyleSheet.absoluteFill, { backgroundColor: dark ? '#1F1215' : '#F3E9E5' }]} dataSet={{ theme: dark ? 'dark' : 'light' }} />
    </View>
  );
}

export function MapLegend({ cats, t }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 22, marginTop: -8, marginBottom: 6 }}>
      {cats.map(([k, l]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: CATCOL[k] }} />
          <Text style={{ color: t.muted, fontSize: 12 }}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

const STYLE = `
.leaflet-container { font-family: inherit; background: #F3E9E5; }
.zs-tiles { filter: grayscale(0.85) sepia(0.22) saturate(1.1) brightness(1.04) contrast(0.92); }
[data-theme="dark"] .zs-tiles { filter: invert(1) hue-rotate(185deg) grayscale(0.7) sepia(0.25) brightness(0.82) contrast(0.95); }
[data-theme="dark"].leaflet-container, [data-theme="dark"] .leaflet-container { background: #1F1215; }
.zs-city { white-space: nowrap; pointer-events: none; }
.zs-city span { display: inline-block; transform: translate(-50%, 14px); font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-size: 17px; color: #8E1B32; background: rgba(251,245,242,0.88); padding: 2px 10px; border-radius: 999px; border: 1px solid #D9B46A; box-shadow: 0 2px 8px rgba(60,20,30,0.12); letter-spacing: 0.2px; }
[data-theme="dark"] .zs-city span { color: #F3C7C9; background: rgba(31,18,21,0.9); border-color: #B8893C; }
.zs-pin-wrap { background: none; border: none; }
.zs-pin { position: relative; width: 36px; height: 36px; margin: 2px auto 0; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); background: var(--c); border: 3px solid #fff; box-shadow: 0 4px 12px rgba(60,20,30,0.35); transition: transform .15s ease; cursor: pointer; }
.zs-pin b { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; transform: rotate(45deg); color: #fff; font: 800 14px/1 -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
.zs-pin:hover { transform: rotate(-45deg) scale(1.12); }
.zs-pin.on { transform: rotate(-45deg) scale(1.28); border-color: #D9B46A; box-shadow: 0 0 0 4px rgba(217,180,106,0.35), 0 6px 16px rgba(60,20,30,0.4); }
.zs-tip { background: #1A0F11; color: #fff; border: none; border-radius: 10px; padding: 7px 10px; font-size: 13px; box-shadow: 0 6px 16px rgba(0,0,0,0.25); }
.zs-tip::before { border-top-color: #1A0F11 !important; }
.leaflet-control-zoom { border: none !important; box-shadow: 0 4px 12px rgba(60,20,30,0.18) !important; border-radius: 12px !important; overflow: hidden; }
.leaflet-control-zoom a { color: #8E1B32 !important; width: 34px !important; height: 34px !important; line-height: 34px !important; }
.leaflet-control-attribution { font-size: 10px; background: rgba(255,255,255,0.7) !important; border-radius: 8px 0 0 0; }
`;
