import { useMemo, useRef, useState } from 'react';
import GrowthCard from '../components/GrowthCard';
import QuickJoin, { goToJoin } from '../components/QuickJoin';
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
import { MomShareCard } from '../components/ShareCard';
import LegalLinks from '../components/LegalLinks';
import PushCard from '../components/PushCard';
import WebMap, { MapLegend } from '../components/WebMap';
const WEB = Platform.OS === 'web';

import { joinNames, regionFor, useCities } from '../lib/cities';
import { Card, Chip, ChipRow, H1, H2, Muted, confirmAsk } from '../components/ui';
import { supabase } from '../lib/supabase';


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
      <Hero t={t} night={night} winW={winW} names={names} onAdmin={onAdmin} onSalons={onSalons} userId={userId}
        onDibs={goToJoin}
        line={salons.length ? `${total} open ${day ? 'tomorrow' : 'today'} in ${names}.` : `Last-minute beauty slots in ${names}.`}
        freed={freed[0] && byId[freed[0].salon_id] ? { o: freed[0], s: byId[freed[0].salon_id] } : null} />
      <View style={{ marginHorizontal: 16, marginTop: 10, borderRadius: 18, backgroundColor: '#F7E4E1', borderWidth: 1.5, borderColor: '#D9B46A', paddingVertical: winW >= 640 ? 22 : 16, paddingHorizontal: winW >= 640 ? 24 : 16, alignItems: 'center' }}>
        <Text style={{ color: '#8E1B32', fontWeight: '800', letterSpacing: 3, fontSize: 12, textAlign: 'center' }}>THE APP EVERY WOMAN NEEDS</Text>
        <Text style={{ marginTop: 8, textAlign: 'center', fontFamily: SERIF, fontStyle: 'italic', fontSize: winW >= 640 ? 36 : 25, lineHeight: winW >= 640 ? 44 : 31, color: '#5A2A33' }}>
          Bringing <Text style={{ color: '#8E1B32', fontWeight: '700', fontStyle: 'normal' }}>busy women</Text> and <Text style={{ color: '#8E1B32', fontWeight: '700', fontStyle: 'normal' }}>local salons</Text> together.
        </Text>
      </View>
      <QuickJoin userId={userId} />
      <SalonBanner winW={winW} onSalons={onSalons} />
      <GrowthCard onJoin={goToJoin} />
      {error && <Text style={{ color: t.brand, margin: 20 }}>Couldn’t load: {error}</Text>}
      {DEMO && (
        <View style={{ marginHorizontal: 20, marginTop: 10, backgroundColor: t.pink, borderRadius: 12, padding: 10 }}>
          <Text style={{ color: t.pinkText, fontWeight: '700', fontSize: 13 }}>Demo · sample salons, to show how Zsazsy works. Bookings here are not real.</Text>
        </View>
      )}
      {!loading && !salons.length && (
        <View style={{ paddingHorizontal: 20, marginTop: 16, gap: 12 }}>
          <Card style={{ gap: 6, paddingRight: winW >= 640 ? 230 : undefined, minHeight: winW >= 640 ? 136 : undefined, justifyContent: 'center' }}>
            {winW >= 640 && <Image source={require('../../assets/flag.png')} style={{ position: 'absolute', right: 26, top: 12, width: 180, height: 99, transform: [{ rotate: '-4deg' }] }} accessibilityLabel="American flag" />}
            {winW < 640 && <Image source={require('../../assets/flag.png')} style={{ position: 'absolute', right: 12, top: 14, width: 128, height: 70, transform: [{ rotate: '-4deg' }] }} accessibilityLabel="American flag" />}
            <Text style={{ fontFamily: 'Georgia', letterSpacing: -0.5, fontSize: winW >= 640 ? 38 : 30, color: t.gold, fontWeight: '700', paddingRight: winW < 640 ? 128 : 0 }}>Look hot. On your time, <Text style={{ fontStyle: 'italic' }}>dahling.</Text></Text>
            <Text style={{ fontSize: 16, color: t.text, fontWeight: '600' }}>Free beauty slots pop up, synced to your calendar. Tap, book, glow.</Text>
            <Muted>Launching soon in {names} — be the first to grab freed-up times.</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <Text style={{ fontFamily: 'Georgia', fontStyle: 'italic', fontSize: 18, color: t.gold, fontWeight: '700', marginRight: 4 }}>Moms glow. Salons grow.</Text>
              <View style={{ borderWidth: 1, borderColor: t.gold, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 12 }}><Text style={{ color: t.gold, fontSize: 13, fontWeight: '800' }}>Moms: always free</Text></View>
              <View style={{ backgroundColor: '#8E1B32', borderRadius: 20, paddingVertical: 5, paddingHorizontal: 12 }}><Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>Salons: 3 months free</Text></View>
            </View>
          </Card>
          {WEB ? (
            <MapRow t={t} style={{ marginHorizontal: 0, marginVertical: 0 }}>
              {(h) => <WebMap cityList={cityList} dark={t.bg === '#140A0C'} height={h} />}
            </MapRow>
          ) : MapView && Marker && cityList.length ? (
            <View style={{ height: 260, padding: 8, borderRadius: 20, borderWidth: 1, borderColor: t.gold, backgroundColor: t.card }}>
              <View style={{ flex: 1, borderRadius: 14, overflow: 'hidden' }}>
                <MapView style={StyleSheet.absoluteFill} initialRegion={regionFor(cityList)} showsPointsOfInterest={false}>
                  {cityList.map((c) => <Marker key={c.name} coordinate={{ latitude: c.lat, longitude: c.lng }} title={c.name} pinColor="#8E1B32" />)}
                </MapView>
              </View>
            </View>
          ) : null}
          <DibsWithMama t={t} userId={userId} />
          <PushCard userId={userId} />
          <MomShareCard userId={userId} />
          <LegalLinks t={t} />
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
                {!!o.note && <Text style={[st.freedLine, { fontSize: 13, fontStyle: 'italic', marginTop: 2 }]} numberOfLines={2}>“{o.note}”</Text>}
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
        <View style={{ marginTop: 12 }}><PushCard userId={userId} /></View>
        <View style={{ marginTop: 12 }}><MomShareCard userId={userId} /><LegalLinks t={t} /></View>
      </View>
      </>}
    </ScrollView>
  );
}

const MAMA = require('../../assets/mama.jpg');
const TEXAS = require('../../assets/texas.png');
const SERIF = 'Georgia';

// Sign out of this phone or browser. Guest accounts can't be signed back into, so we say so first.
async function signOutNow(admin) {
  const ok = await confirmAsk('Sign out, dahling?',
    admin ? 'You’ll leave the admin account on this device. To come back as admin, open zsazsy.com/?admin and sign in with your admin email.'
          : 'You’ll start fresh as a new guest on this device, and your current bookings and first-dibs picks won’t show here any more.',
    'Sign out');
  if (ok) await supabase.auth.signOut();
}

// Highlighted invitation for salon owners, near the top of the page.
function SalonBanner({ winW, onSalons }) {
  const wide = winW >= 760;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 14, borderRadius: 22, backgroundColor: '#1A0A0E', borderWidth: 1, borderColor: '#B8893C', padding: wide ? 24 : 18, flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch', gap: 14 }}>
      <View style={{ flex: wide ? 1 : undefined, gap: 6 }}>
        <Text style={{ color: '#D9B46A', fontSize: 12, fontWeight: '800', letterSpacing: 2 }}>FOR SALONS IN FRISCO & NEARBY</Text>
        <Text style={{ color: '#fff', fontFamily: 'Georgia', fontSize: wide ? 26 : 22, fontWeight: '700' }}>A client cancelled? Post the free time in 2 taps.</Text>
        <Text style={{ color: '#E9D6D3', fontSize: 15, lineHeight: 21 }}>Moms nearby get a pop-up 💋 No commission · keep your own booking system. Be one of the first 13 founding salons: 3 months free, then $19/mo + tax, locked in while you stay.</Text>
      </View>
      <Pressable onPress={onSalons} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: '#8E1B32', borderRadius: 30, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', opacity: pressed ? 0.8 : 1 })}>
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>Add my salon →</Text>
      </Pressable>
    </View>
  );
}

function TopButtons({ t, onAdmin, onSalons, dark, userId }) {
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
      {userId && (
        <Pressable onPress={() => signOutNow(!!onAdmin)} accessibilityRole="button" style={({ pressed }) => [btn, { borderColor: dark ? '#5A3A40' : '#E8C9C4', backgroundColor: dark ? 'transparent' : '#fff', opacity: pressed ? 0.7 : 1 }]}>
          <Text style={{ color: dark ? '#F3E1DE' : '#1A0F11', fontSize: 14, fontWeight: '600' }}>Sign out</Text>
        </Pressable>
      )}
    </View>
  );
}

// The top of the page: one layout, light by day and Midnight Glam by night.
const HERO = {
  night: { bg: '#1A0A0E', line: '#B8893C', logo: '#D9B46A', kicker: '#F3E1DE', title: '#D9B46A', body: '#C9A9AE', btn: '#D9B46A', btnText: '#1A0A0E', photo: '#3A1A22' },
  day: { bg: '#F7E4E1', line: '#D9B46A', logo: '#B8893C', kicker: '#8E1B32', title: '#8E1B32', body: '#5A3A40', btn: '#8E1B32', btnText: '#FFFFFF', photo: '#F0D6D4' },
};
function Hero({ t, night, winW, line, onAdmin, onSalons, onDibs, userId }) {
  const small = winW < 560;
  const c = night ? HERO.night : HERO.day;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, marginBottom: 4, borderRadius: 18, backgroundColor: c.bg, borderWidth: 1, borderColor: c.line, paddingHorizontal: small ? 12 : 18, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: small ? 8 : 14, flexWrap: 'wrap' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Image source={TEXAS} style={{ width: small ? 32 : 40, height: small ? 30 : 38 }} accessibilityLabel="Map of Texas with a kiss" />
        <Text style={{ fontFamily: 'Snell Roundhand', fontSize: small ? 30 : 34, color: night ? '#E2BE6E' : '#A9782A', fontWeight: '900', textShadowColor: night ? '#8A6420' : '#7A5416', textShadowOffset: { width: 0.6, height: 0.6 }, textShadowRadius: 0.6 }}>Zsazsy</Text>
      </View>
      {winW >= 760 && <Text style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 17, color: c.kicker }}>Busy woman by day. <Text style={{ color: c.title, fontWeight: '700', fontStyle: 'normal' }}>Zsazsy by night.</Text></Text>}
      <View style={{ flex: 1 }} />
      <Pressable onPress={onDibs} accessibilityRole="button" style={({ pressed }) => ({ backgroundColor: c.btn, paddingHorizontal: small ? 12 : 16, height: small ? 32 : 36, justifyContent: 'center', borderRadius: 18, opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ color: c.btnText, fontWeight: '700', fontSize: small ? 13 : 14 }}>Join free</Text>
      </Pressable>
      <TopButtons t={t} onAdmin={onAdmin} onSalons={onSalons} dark={night} userId={userId} />
      {winW < 760 && <Text style={{ width: '100%', textAlign: 'center', fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, color: c.kicker, paddingBottom: 2 }}>Busy woman by day. <Text style={{ color: c.title, fontWeight: '700', fontStyle: 'normal' }}>Zsazsy by night.</Text></Text>}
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
    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: t.gold, backgroundColor: '#F0D6D4', minHeight: big ? 300 : 0, flex: 1 }}>
      <Image source={require('../../assets/mama.jpg')} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Smiling mom winking" />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'rgba(26,15,17,0.5)' }}>
        <Text style={{ color: '#FBF1EE', fontSize: big ? 17 : 14, fontStyle: 'italic', fontFamily: 'Georgia' }}>Busy woman by day.</Text>
        <Text style={{ color: '#D9B46A', fontSize: big ? 28 : 22, fontWeight: '700', fontFamily: 'Georgia' }}>Zsazsy by night.</Text>
      </View>
    </View>
  );
}

// First dibs form, with the mama beside it on the website.
function DibsWithMama({ t, userId }) {
  const { width } = useWindowDimensions();
  return <View style={{ height: width < 720 ? 260 : 340 }}><Mama t={t} big={width >= 720} /></View>;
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
