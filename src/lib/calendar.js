import { Linking, Platform } from 'react-native';

// "Add to calendar" for a booking: a Google Calendar link, and an .ics file for Apple Calendar and others.
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

function details(b) {
  const title = `${b.service} at ${b.salon}`;
  const where = [b.address, b.city].filter(Boolean).join(', ');
  const note = 'Booked on Zsazsy. Can’t make it? Free up your slot in the app so another mama can grab it.';
  return { title, where, note };
}

export function googleCalendarUrl(b) {
  const { title, where, note } = details(b);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(b.start)}/${stamp(b.end)}`, details: note, location: where });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export function openGoogleCalendar(b) {
  const url = googleCalendarUrl(b);
  if (Platform.OS === 'web') window.open(url, '_blank', 'noopener'); else Linking.openURL(url);
}

export function downloadIcs(b) {
  const { title, where, note } = details(b);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zsazsy//Booking//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${b.id}@zsazsy`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(b.start)}`, `DTEND:${stamp(b.end)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note)}`, `LOCATION:${esc(where)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Your Zsazsy appointment', 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  if (Platform.OS === 'web') {
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'zsazsy-booking.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } else {
    Linking.openURL(googleCalendarUrl(b)); // the App Store version will add it to the phone's calendar directly
  }
}
