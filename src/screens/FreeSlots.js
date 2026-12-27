import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, useWindowDimensions, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
// The real map needs a native module. If it can't load (for example in some test viewers),
// a simple drawn map with the same pins is shown instead.
let Maps = null;
try { Maps = require('react-native-maps'); } catch (e) { Maps = null; }
const MapView = Maps?.default ?? null;
const Marker = Maps?.Marker ?? null;
import { CATCOL, CATS, money, useIsNight, useTheme } from '../lib/theme';
import { freeSlots, fmtDay, fmtRange, fmtTime } from '../lib/slots';
import { DEMO, rating } from '../lib/useData';
import FirstDibs from '../components/FirstDibs';
import WebMap, { MapLegend } from '../components/WebMap';
const WEB = Platform.OS === 'web';
// Gold headline letters get a thin black outline (more elegant on both light and dark).
if (WEB && typeof document !== 'undefined' && !document.getElementById('zs-gold')) {
  const el = document.createElement('style');
  el.id = 'zs-gold';
  el.textContent = '[data-gold]{-webkit-text-stroke:1.4px #140A0C;paint-order:stroke fill;}';
  document.head.appendChild(el);
}
const GOLD = WEB ? { dataSet: { gold: '1' } } : { style: undefined };
import { joinNames, regionFor, useCities } from '../lib/cities';
import { Card, Chip, ChipRow, H1, H2, Muted } from '../components/ui';


export default function FreeSlots({ data, onBook, onSalons, onAdmin, userId }) {
  const t = useTheme();
  const night = useIsNight();
  const { width: winW } = useWindowDimensions();
  const cityList = useCities();
  const CITIES = cityList.map((c) => c.name);
  const names = joinNames(cityList);
  const { salons, busy, openings, loading, error, refresh } = data;
  const [day, setDay] = useState(0);
  const [cat, setCat] = useState('all');
  const [city, setCity] = useState('all');
  const [sel, setSel] = useState(null);
  const shownCities = city === 'all' ? cityList : cityList.filter((c) => c.name === city);
  const region = regionFor(shownCities);
  const scroll = useRef(null);
  const cardY = useRef({});
  const listY = useRef(0);

  const visible = useMemo(
    () => salons.filter((s) => (cat === 'all' || s.category === cat) && (city === 'all' || s.city === city)),
    [salons, cat, city],
  );
  const slotsBySalon = useMemo(
    () => Object.fromEntries(visible.map((s) => [s.id, freeSlots(s, day, busy)])),
    [visible, day, busy],
  );
  const freed = useMemo(() => {
    const ids = new Set(visible.map((s) => s.id));
    return openings.filter((o) => ids.has(o.salon_id)).slice(0, 12);
  }, [openings, visible]);
  const isFreed = (sid, start) => openings.some((o) => o.salon_id === sid && new Date(o.starts_at) <= start && new Date(o.ends_at) > start);
  const total = Object.values(slotsBySalon).reduce((a, x) => a + x.length, 0);
  const byId = Object.fromEntries(salons.map((s) => [s.id, s]));

  function focus(id) {
    setSel(id);
    const y = cardY.current[id];
    if (y != null) scroll.current?.scrollTo({ y: listY.current + y - 12, animated: true });
  }

  if (loading) return <View style={[st.center, { backgroundColor: t.bg }]}><ActivityIndicator color={t.brand} /></View>;

  return (
    <ScrollView
      ref={scroll}
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={t.brand} />}
    >
      <Hero t={t} night={night} winW={winW} names={names} onAdmin={onAdmin} onSalons={onSalons}
        onDibs={() => scroll.current?.scrollToEnd({ animated: true })}
        line={salons.length ? `${total} open ${day ? 'tomorrow' : 'today'} in ${names}.` : `Last-minute beauty slots in ${names}.`}
        freed={freed[0] && byId[freed[0].salon_id] ? { o: freed[0], s: byId[freed[0].salon_id] } : null} />
      {error && <Text style={{ color: t.brand, margin: 20 }}>Couldn’t load: {error}</Text>}
      {DEMO && (
        <View style={{ marginHorizontal: 20, marginTop: 10, backgroundColor: t.pink, borderRadius: 12, padding: 10 }}>
          <Text style={{ color: t.pinkText, fontWeight: '700', fontSize: 13 }}>Demo · sample salons, to show how Zsazsy works. Bookings here are not real.</Text>
        </View>
      )}
      {!loading && !salons.length && (
        <View style={{ paddingHorizontal: 20, marginTop: 16, gap: 12 }}>
          <Card style={{ gap: 6 }}>
            <Text {...GOLD} style={{ fontFamily: 'Snell Roundhand', fontSize: 34, color: t.gold, fontWeight: '700' }}>Coming soon, dahling.</Text>
            <Muted>We’re signing up the best salons in {names} right now. Be the first to grab their freed-up times.</Muted>
          </Card>
          {WEB && (
            <MapRow t={t} style={{ marginHorizontal: 0, marginVertical: 0 }}>
              {(h) => <WebMap cityList={cityList} dark={t.bg === '#140A0C'} height={h} />}
            </MapRow>
          )}
          <DibsWithMama t={t} userId={userId} />
        </View>
      )}

      {salons.length > 0 && <View style={{ gap: 10, marginTop: 14 }}>
        <ChipRow>
          <Chip label="Today" on={day === 0} onPress={() => setDay(0)} />
          <Chip label="Tomorrow" on={day === 1} onPress={() => setDay(1)} />
          <View style={{ width: 8 }} />
          {[['all', 'All cities'], ...CITIES.map((c) => [c, c])].map(([k, l]) => <Chip key={k} label={l} on={city === k} onPress={() => setCity(k)} />)}
        </ChipRow>
        <ChipRow>
          {CATS.map(([k, l]) => <Chip key={k} label={l} on={cat === k} onPress={() => setCat(k)} />)}
        </ChipRow>
      </View>}

      {salons.length > 0 && <>
      <View style={{ paddingHorizontal: 20, marginTop: 24, gap: 2 }}>
        <H2>Just freed up</H2>
        <Muted>Someone’s loss is your gain, dahling. First come, first served.</Muted>
      </View>
      {freed.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20, paddingTop: 12 }}>
          {freed.map((o) => {
            const s = byId[o.salon_id];
            if (!s) return null;
            const label = o.kind === 'opening' ? 'Last-minute opening' : 'Just freed up';
            return (
              <Pressable key={o.id} onPress={() => onBook(s, null, o)} style={({ pressed }) => [st.freed, { backgroundColor: t.brand, opacity: pressed ? 0.85 : 1 }]}>
                <View style={st.badge}><Text style={st.badgeText}>{label}{o.discount_pct ? ` · ${o.discount_pct}% off` : ''}</Text></View>
                <Text style={st.freedTime} numberOfLines={1} adjustsFontSizeToFit>{fmtRange(o.starts_at, o.ends_at, s.timezone)}</Text>
                <Text style={st.freedLine} numberOfLines={1}>{fmtDay(o.starts_at, s.timezone)} · {s.name}</Text>
                <Text style={[st.freedLine, { opacity: 0.8, fontSize: 14 }]}>{s.city}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <Card style={{ marginHorizontal: 20, marginTop: 12 }}>
          <Muted>Nothing freed up right now, dahling. When someone cancels or a salon posts an opening, it shows up here instantly.</Muted>
        </Card>
      )}

      {WEB ? (<>
        <MapRow t={t}>
          {(h) => <WebMap cityList={shownCities} salons={visible} counts={slotsBySalon} sel={sel} onPick={focus} dark={t.bg === '#140A0C'} height={h} />}
        </MapRow>
        <MapLegend t={t} cats={CATS.filter(([k]) => k !== 'all' && (cat === 'all' ? visible.some((s) => s.category === k) : k === cat))} />
      </>) : (
      <View style={[st.mapWrap, { borderColor: t.line, backgroundColor: t.bg2 }]}>
        {MapView && Marker ? (
          <MapView style={StyleSheet.absoluteFill} initialRegion={region} showsPointsOfInterest={false}>
            {visible.map((s) => (
              <Marker key={s.id} coordinate={{ latitude: s.lat, longitude: s.lng }} onPress={() => focus(s.id)} tracksViewChanges={false}>
                <Pin n={slotsBySalon[s.id].length} cat={s.category} on={sel === s.id} />
              </Marker>
            ))}
          </MapView>
        ) : (
          <SimpleMap region={region} cityList={shownCities} salons={visible} counts={slotsBySalon} sel={sel} onPick={focus} t={t} />
        )}
      </View>
      )}

      <View style={{ paddingHorizontal: 20, gap: 12 }} onLayout={(e) => { listY.current = e.nativeEvent.layout.y; }}>
        {visible.map((s) => {
          const slots = slotsBySalon[s.id];
          const r = rating(s);
          return (
            <View key={s.id} onLayout={(e) => { cardY.current[s.id] = e.nativeEvent.layout.y; }}>
              <Card style={sel === s.id ? { borderColor: t.brand, borderWidth: 2 } : null}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.text, fontSize: 18, fontWeight: '700' }}>{s.name}</Text>
                    <Text style={{ color: t.muted, fontSize: 14, marginTop: 2 }}>
                      <Text style={{ color: CATCOL[s.category] }}>● </Text>
                      {CATS.find((c) => c[0] === s.category)[1]} · {s.city}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: t.text, fontSize: 15 }}>{r ? <><Text style={{ color: '#D9A520' }}>★ </Text><Text style={{ fontWeight: '700' }}>{r.avg}</Text> ({r.n})</> : <Text style={{ color: t.muted }}>New</Text>}</Text>
                    {s.services[0] && <Text style={{ color: t.muted, fontSize: 14 }}>from <Text style={{ color: t.brand, fontWeight: '700' }}>{money(s.services[0].price_cents)}</Text></Text>}
                  </View>
                </View>
                {slots.length ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                    {slots.slice(0, 7).map((x) => {
                      const fr = isFreed(s.id, x);
                      return (
                        <Pressable key={x.getTime()} onPress={() => onBook(s, x, fr ? openings.find((o) => o.salon_id === s.id && new Date(o.starts_at) <= x && new Date(o.ends_at) > x) : undefined)} style={({ pressed }) => [st.time, { borderColor: fr ? t.pink : t.line, backgroundColor: fr ? t.pink : t.bg, opacity: pressed ? 0.7 : 1 }]}>
                          <Text style={{ color: fr ? t.pinkText : t.text, fontWeight: fr ? '700' : '500', fontSize: 15 }}>{fmtTime(x, s.timezone)}</Text>
                        </Pressable>
                      );
                    })}
                    {slots.length > 7 && (
                      <Pressable onPress={() => onBook(s, null)} style={[st.time, { borderColor: t.line }]}>
                        <Text style={{ color: t.muted, fontSize: 15 }}>+{slots.length - 7} more</Text>
                      </Pressable>
                    )}
                  </View>
                ) : (
                  <Muted style={{ marginTop: 10 }}>No free times {day ? 'tomorrow' : 'today'}.</Muted>
                )}
              </Card>
            </View>
          );
        })}
        <View style={{ marginTop: 12 }}><DibsWithMama t={t} userId={userId} /></View>
      </View>
      </>}
    </ScrollView>
  );
}

const MAMA = require('../../assets/mama.jpg');
const TEXAS = require('../../assets/texas.png');
const SERIF = 'Georgia';

function TopButtons({ t, onAdmin, onSalons, dark }) {
  const btn = { justifyContent: 'center', borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, height: 36 };
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      {onAdmin && (
        <Pressable onPress={onAdmin} accessibilityRole="button" style={({ pressed }) => [btn, { borderColor: '#D9B46A', backgroundColor: dark ? 'transparent' : '#fff', opacity: pressed ? 0.7 : 1 }]}>
          <Text style={{ color: dark ? '#D9B46A' : '#B8893C', fontSize: 14, fontWeight: '700' }}>Admin</Text>
        </Pressable>
      )}
      <Pressable onPress={onSalons} accessibilityRole="button" style={({ pressed }) => [btn, { flexDirection: 'row', alignItems: 'center', gap: 6, borderColor: dark ? '#5A3A40' : '#E8C9C4', backgroundColor: dark ? 'transparent' : '#fff', opacity: pressed ? 0.7 : 1 }]}>
        <Text style={{ color: dark ? '#D9B46A' : '#8E1B32', fontSize: 14 }}>✂︎</Text>
        <Text style={{ color: dark ? '#F3E1DE' : '#1A0F11', fontSize: 14, fontWeight: '600' }}>For salons</Text>
      </Pressable>
    </View>
  );
}

// The top of the page: Pink Champagne by day, Midnight Glam by night.
function Hero({ t, night, winW, names, line, freed, onAdmin, onSalons, onDibs }) {
  const small = winW < 560;
  if (night) {
    return (
      <View style={{ margin: 16, marginBottom: 4, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1A0A0E', borderWidth: 1, borderColor: '#B8893C' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={TEXAS} style={{ width: small ? 40 : 54, height: small ? 38 : 51 }} accessibilityLabel="Map of Texas with a kiss" />
            <Text {...GOLD} style={{ fontFamily: 'Snell Roundhand', fontSize: small ? 28 : 36, color: '#D9B46A', fontWeight: '700' }}>Zsazsy</Text>
          </View>
          <TopButtons t={t} onAdmin={onAdmin} onSalons={onSalons} dark />
        </View>
        <View style={{ flexDirection: 'row', minHeight: small ? 250 : 340 }}>
          <View style={{ flex: 1.15, paddingHorizontal: small ? 18 : 32, paddingVertical: 22, justifyContent: 'center', gap: small ? 8 : 12 }}>
            <Text style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: small ? 16 : 22, color: '#F3E1DE' }}>Mama by day.</Text>
            <Text {...GOLD} style={{ fontFamily: SERIF, fontSize: small ? 34 : 56, lineHeight: small ? 38 : 60, color: '#D9B46A', fontWeight: '700' }}>Zsazsy{'\n'}by night.</Text>
            <Text style={{ fontSize: small ? 13 : 16, color: '#C9A9AE', lineHeight: small ? 19 : 24 }}>{line} Pick a time, book in two taps, dahling.</Text>
            <Pressable onPress={onDibs} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: 'flex-start', backgroundColor: '#D9B46A', paddingHorizontal: small ? 16 : 24, paddingVertical: small ? 10 : 13, borderRadius: 26, marginTop: 4, opacity: pressed ? 0.85 : 1 })}>
              <Text style={{ color: '#1A0A0E', fontWeight: '700', fontSize: small ? 14 : 16 }}>Get first dibs, dahling</Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, backgroundColor: '#3A1A22' }}>
            <Image source={MAMA} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0.92 }} resizeMode="cover" accessibilityLabel="Smiling mom winking" />
          </View>
        </View>
      </View>
    );
  }
  const photoW = small ? 128 : 220;
  return (
    <View style={{ margin: 16, marginBottom: 4, borderRadius: 22, backgroundColor: '#F7E4E1', borderWidth: 1, borderColor: '#E8C9C4', padding: small ? 16 : 26 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={TEXAS} style={{ width: small ? 40 : 54, height: small ? 38 : 51 }} accessibilityLabel="Map of Texas with a kiss" />
          <Text {...GOLD} style={{ fontFamily: 'Snell Roundhand', fontSize: small ? 30 : 40, color: '#B8893C', fontWeight: '700' }}>Zsazsy</Text>
        </View>
        <TopButtons t={t} onAdmin={onAdmin} onSalons={onSalons} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 14 : 32, marginTop: small ? 14 : 20 }}>
        <View style={{ width: photoW, height: Math.round(photoW * 1.25), borderTopLeftRadius: photoW / 2, borderTopRightRadius: photoW / 2, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden', borderWidth: 2, borderColor: '#D9B46A', backgroundColor: '#F0D6D4' }}>
          <Image source={MAMA} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Smiling mom winking" />
        </View>
        <View style={{ flex: 1, gap: small ? 8 : 12 }}>
          <Text style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: small ? 14 : 18, color: '#B8893C' }}>Mama by day. Zsazsy by night.</Text>
          <Text style={{ fontFamily: SERIF, fontSize: small ? 22 : 40, lineHeight: small ? 27 : 46, color: '#8E1B32', fontWeight: '700' }}>Someone cancelled?{'\n'}It's yours, dahling.</Text>
          <Text style={{ fontSize: small ? 13 : 16, color: '#5A3A40', lineHeight: small ? 19 : 24 }}>{line}</Text>
          {freed && (
            <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8C9C4', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ fontSize: 13, color: '#1A0F11', fontWeight: '600' }}>{freed.s.name} · {fmtTime(new Date(freed.o.starts_at), freed.s.timezone)}</Text>
              <Text style={{ fontSize: 13, color: '#8E1B32', fontWeight: '700' }}>{freed.o.discount_pct ? `${freed.o.discount_pct}% off · ` : ''}{freed.s.city}</Text>
            </View>
          )}
          <Pressable onPress={onDibs} accessibilityRole="button" style={({ pressed }) => ({ alignSelf: 'flex-start', backgroundColor: '#8E1B32', paddingHorizontal: small ? 16 : 24, paddingVertical: small ? 10 : 13, borderRadius: 26, opacity: pressed ? 0.85 : 1 })}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: small ? 14 : 16 }}>Get first dibs, dahling</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// Website: the map in a gold card frame.
function MapRow({ t, style, children }) {
  const { width } = useWindowDimensions();
  const h = width < 560 ? 260 : 320;
  return (
    <View style={[{ margin: 20, height: h, padding: 8, borderRadius: 20, borderWidth: 1, borderColor: t.gold, backgroundColor: t.card }, style]}>
      <View style={{ flex: 1, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: t.line }}>{children(h - 18)}</View>
    </View>
  );
}

// The winking Zsazsy mama.
function Mama({ t, big }) {
  return (
    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: t.gold, backgroundColor: '#F0D6D4', minHeight: 300, flex: 1 }}>
      <Image source={require('../../assets/mama.jpg')} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Smiling mom winking" />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'rgba(26,15,17,0.5)' }}>
        <Text style={{ color: '#FBF1EE', fontSize: big ? 17 : 14, fontStyle: 'italic', fontFamily: 'Georgia' }}>Mama by day.</Text>
        <Text {...GOLD} style={{ color: '#D9B46A', fontSize: big ? 28 : 22, fontWeight: '700', fontFamily: 'Snell Roundhand, Georgia' }}>Zsazsy by night.</Text>
      </View>
    </View>
  );
}

// First dibs form, with the mama beside it on the website.
function DibsWithMama({ t, userId }) {
  const { width } = useWindowDimensions();
  if (!WEB) return <FirstDibs userId={userId} />;
  if (width < 720) return <View style={{ gap: 12 }}><View style={{ height: 320 }}><Mama t={t} /></View><FirstDibs userId={userId} /></View>;
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'stretch' }}>
      <View style={{ flex: 1.4 }}><FirstDibs userId={userId} /></View>
      <View style={{ flex: 1, display: 'flex' }}><Mama t={t} big /></View>
    </View>
  );
}

function Pin({ n, cat, on }) {
  return (
    <View style={[st.pin, { backgroundColor: n ? CATCOL[cat] : '#9A8E8A', transform: [{ scale: on ? 1.25 : 1 }] }]}>
      <Text style={st.pinText}>{n}</Text>
    </View>
  );
}

// Drawn map: city names and pins placed by their real coordinates.
function SimpleMap({ region: REGION, cityList, salons, counts, sel, onPick, t }) {
  const [box, setBox] = useState(null);
  const lat0 = REGION.latitude + REGION.latitudeDelta / 2, lng0 = REGION.longitude - REGION.longitudeDelta / 2;
  const pos = (lat, lng) => box && ({ left: ((lng - lng0) / REGION.longitudeDelta) * box.w - 17, top: ((lat0 - lat) / REGION.latitudeDelta) * box.h - 17 });
  const cities = cityList.map((c) => [c.name, c.lat, c.lng]);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box && salons.map((s) => (
        <Pressable key={s.id} onPress={() => onPick(s.id)} style={{ position: 'absolute', ...pos(s.lat, s.lng) }} hitSlop={6}>
          <Pin n={counts[s.id].length} cat={s.category} on={sel === s.id} />
        </Pressable>
      ))}
      {box && cities.map(([name, la, ln]) => (
        <Text key={name} style={{ position: 'absolute', left: Math.min(Math.max(pos(la, ln).left - 120, 8), box.w - 110), top: Math.min(Math.max(pos(la, ln).top + 30, 6), box.h - 30), color: t.muted, fontSize: 18, fontStyle: 'italic', fontFamily: 'Georgia', backgroundColor: t.bg2, opacity: 0.92, paddingHorizontal: 6, borderRadius: 8, overflow: 'hidden' }}>{name}</Text>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  freed: { width: 240, borderRadius: 18, padding: 14, gap: 3 },
  badge: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 4 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  freedTime: { color: '#fff', fontSize: 24, fontWeight: '700' },
  freedLine: { color: '#fff', fontSize: 15 },
  mapWrapWeb: { margin: 20, borderRadius: 20, overflow: 'hidden', borderWidth: 1, shadowColor: '#3C141E', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  mapWrap: { height: 260, margin: 20, borderRadius: 18, overflow: 'hidden', borderWidth: 1 },
  pin: { minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff', paddingHorizontal: 6 },
  pinText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  time: { height: 40, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
});
