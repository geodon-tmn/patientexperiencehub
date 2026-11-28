/**
 * Central configuration for the Comfidental Inc. prototype.
 * `verified` = supplied by the client brief. `provisional` = awaiting client approval.
 */
import heroPhoto from '@/assets/photos/hero.jpg';
import comfortPhoto from '@/assets/photos/comfort.jpg';

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export const site = {
  prototypeMode: true,
  showTestimonials: false, // provisional: enable only once verified reviews are supplied

  practice: {
    name: 'Comfidental Inc.', // verified
    logoText: 'Comfidental Inc.', // provisional typographic wordmark (official logo not yet supplied)
    description:
      'Gentle, personalised family dentistry in Belleville, St Michael, Barbados.', // provisional
    since: 2013, // verified (brief)
  },

  brand: {
    petrol: '#005B6B',
    petrolHover: '#004957',
    slate: '#21343D',
    deep: '#103D4D',
    muted: '#596A73',
    whatsapp: '#25D366',
  },

  contact: {
    phoneDisplay: '+1 (246) 622-6634', // verified
    phoneHref: 'tel:+12466226634',
    /** NOT verified. Leave null until the practice confirms its WhatsApp number. */
    whatsappNumber: null as string | null,
    address: {
      lines: ['Belleville, St Michael, Barbados'], // verified general area only — no street address supplied
      short: 'Belleville, St Michael, Barbados',
    },
    directionsUrl:
      'https://www.google.com/maps/search/?api=1&query=Belleville%2C+St+Michael%2C+Barbados',
    email: null as string | null, // not supplied
  },

  /** Social links are not supplied. Add URLs here when verified. */
  social: [] as { label: string; url: string }[],

  timezone: 'America/Barbados',

  /** Verified opening hours. `null` = closed / confirm with practice. Times are 24h. */
  hours: [
    { key: 'mon', label: 'Monday', open: '08:00', close: '16:00' },
    { key: 'tue', label: 'Tuesday', open: '08:00', close: '16:00' },
    { key: 'wed', label: 'Wednesday', open: null, close: null, note: 'Closed' },
    { key: 'thu', label: 'Thursday', open: '08:00', close: '16:00' },
    { key: 'fri', label: 'Friday', open: '08:00', close: '16:00' },
    { key: 'sat', label: 'Saturday', open: '08:00', close: '12:00' },
    { key: 'sun', label: 'Sunday', open: null, close: null, note: 'Confirm with practice' },
  ] as { key: DayKey; label: string; open: string | null; close: string | null; note?: string }[],

  /** Simulated availability (demonstration only). */
  booking: {
    slotMinutes: 30,
    daysAhead: 42,
    sundayAvailable: false,
    /** Fraction of slots marked as already taken, deterministically. */
    simulatedTakenRatio: 0.28,
    durations: {
      checkup: 45,
      filling: 60,
      whitening: 60,
      children: 30,
      emergency: 30,
      other: 30,
    } as Record<string, number>,
  },

  photography: {
    hero: {
      src: heroPhoto,
      alt: 'A smiling dentist in a white coat chatting with a relaxed patient in a dental chair.',
      placeholder: true,
    },
    comfort: {
      src: comfortPhoto,
      alt: 'A dental team member sitting beside a patient, calmly explaining the next step of the visit.',
      placeholder: true,
    },
  },
};

export const navLinks = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function formatTime12(t: string) {
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
}
