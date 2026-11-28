/**
 * Static site configuration. Editable text, contact details, hours and
 * services come from the API (see hooks/use-site.ts) and are managed in
 * the staff area under Website content and Availability.
 */
import heroPhoto from '@/assets/photos/hero.jpg';
import comfortPhoto from '@/assets/photos/comfort.jpg';

export const site = {
  photography: {
    hero: {
      src: heroPhoto,
      alt: 'A smiling dentist in a white coat chatting with a relaxed patient in a dental chair.',
    },
    comfort: {
      src: comfortPhoto,
      alt: 'A dental team member sitting beside a patient, calmly explaining the next step of the visit.',
    },
  },
};

export const navLinks = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export { formatTime12 } from '@workspace/contracts';
