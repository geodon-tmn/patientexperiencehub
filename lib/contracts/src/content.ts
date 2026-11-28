import { z } from 'zod';

/**
 * Website content that practice staff can edit from the admin area.
 * Everything here is public. Defaults are used until staff save changes.
 */
const line = z.string().trim().max(400);
const para = z.string().trim().max(2000);

export const serviceSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).max(60),
  name: z.string().trim().min(1).max(80),
  summary: line,
  intro: para,
  bookingType: z.string().max(40).nullable().default(null),
  expect: z.array(line).max(12),
  prepare: z.array(line).max(12).default([]),
  faqs: z.array(z.object({ q: line, a: para })).max(12),
  urgent: z.boolean().default(false),
  visible: z.boolean().default(true),
});
export type Service = z.infer<typeof serviceSchema>;

export const contentSchema = z.object({
  practice: z.object({
    name: z.string().trim().min(1).max(80),
    legalName: z.string().trim().max(120),
    tagline: line,
    description: para,
    since: z.number().int().min(1900).max(2100),
  }),
  announcement: z.object({ enabled: z.boolean(), text: line }),
  hero: z.object({ eyebrow: line, title: line, highlight: line, subtitle: line }),
  trust: z.array(line).max(4),
  comfort: z.object({ title: line, body: para }),
  about: z.object({
    title: line,
    intro: para,
    values: z.array(z.object({ title: line, body: para })).max(8),
  }),
  contact: z.object({
    phoneDisplay: z.string().trim().max(40),
    phoneE164: z.string().regex(/^\+?[0-9]{7,15}$/),
    addressLines: z.array(line).min(1).max(4),
    email: z.string().email().max(120).nullable(),
    directionsUrl: z.string().url().max(500),
  }),
  booking: z.object({
    intro: para,
    policy: para,
    confirmationNote: para,
  }),
  privacy: z.object({ paragraphs: z.array(para).min(1).max(20) }),
  services: z.array(serviceSchema).max(20),
});
export type SiteContent = z.infer<typeof contentSchema>;

export const defaultServices: Service[] = [
  {
    slug: 'check-ups-and-cleanings',
    name: 'Check-ups & Cleanings',
    summary: 'Preventive care to keep your smile healthy.',
    bookingType: 'checkup',
    intro:
      'Regular check-ups help us look after your teeth and gums over time, and give you a calm moment to ask questions about your oral health.',
    expect: [
      'A friendly conversation about how your teeth and gums have been feeling.',
      'A careful examination of your teeth, gums and mouth.',
      'A professional clean to remove build-up that brushing can miss.',
      'Clear, simple advice for caring for your smile at home.',
    ],
    prepare: [
      'Bring a list of any medications you take.',
      'Note any questions or concerns you would like to discuss.',
      'Let us know if you feel anxious — we will take things at your pace.',
    ],
    faqs: [
      { q: 'How often should I have a check-up?', a: 'This varies from person to person. Your dentist will recommend a schedule that suits your needs.' },
      { q: 'Does a cleaning hurt?', a: 'Most patients find cleanings comfortable. If any area feels sensitive, let us know and we will adjust our approach.' },
    ],
  },
  {
    slug: 'fillings',
    name: 'Fillings',
    summary: 'Restore and protect your teeth.',
    bookingType: 'filling',
    intro:
      'A filling can repair a tooth affected by decay or minor damage, helping to protect it going forward. Your dentist will explain whether a filling is right for you.',
    expect: [
      'An examination to understand the tooth and talk through your options.',
      'Numbing where appropriate, so you stay comfortable.',
      'Careful removal of decay and placement of the filling.',
      'Guidance on caring for the tooth afterwards.',
    ],
    prepare: [
      'Eat a light meal beforehand, as your mouth may feel numb for a while afterwards.',
      'Tell us about any sensitivity or discomfort you have noticed.',
    ],
    faqs: [
      { q: 'How long does a filling take?', a: 'Timing depends on the tooth and the type of filling. We will give you an estimate during your visit.' },
      { q: 'Will I be able to eat afterwards?', a: 'Your dentist will advise you, especially while any numbness wears off.' },
    ],
  },
  {
    slug: 'teeth-whitening',
    name: 'Teeth Whitening',
    summary: 'Brighten your smile safely and effectively.',
    bookingType: 'whitening',
    intro:
      'Whitening can lighten the natural shade of your teeth. We start with an assessment, as whitening is not suitable for everyone and results vary between patients.',
    expect: [
      'A consultation to check whether whitening is suitable for you.',
      'An honest conversation about what results may be realistic.',
      'A treatment approach chosen with your comfort in mind.',
    ],
    prepare: [
      'A recent check-up helps ensure your teeth and gums are healthy before whitening.',
      'Let us know if you have experienced tooth sensitivity.',
    ],
    faqs: [
      { q: 'Will whitening work on crowns or fillings?', a: 'Whitening generally affects natural tooth enamel only. Your dentist can explain how this may affect your smile.' },
      { q: 'Is whitening suitable for me?', a: 'Suitability depends on your oral health and other factors. We will assess this with you first.' },
    ],
  },
  {
    slug: 'childrens-dentistry',
    name: 'Children’s Dentistry',
    summary: 'Gentle dental care for growing smiles.',
    bookingType: 'children',
    intro:
      'We aim to make dental visits a positive, unhurried experience for children, helping them build healthy habits and feel at ease from an early age.',
    expect: [
      'A relaxed introduction to the dental chair and the people in the room.',
      'A gentle check of your child’s teeth and gums.',
      'Simple, practical tips for brushing and healthy snacks.',
      'Time for parents and guardians to ask questions.',
    ],
    prepare: [
      'Talk about the visit positively and simply beforehand.',
      'Choose a time of day when your child is usually rested.',
    ],
    faqs: [
      { q: 'When should my child first visit the dentist?', a: 'Please contact the practice for guidance on timing for your child.' },
      { q: 'Can I stay with my child?', a: 'Parents and guardians are welcome to stay with their child during the visit.' },
    ],
  },
  {
    slug: 'emergency-visits',
    name: 'Emergency Visits',
    summary: 'Contact the practice for urgent dental concerns.',
    bookingType: 'emergency',
    urgent: true,
    intro:
      'If you have an urgent dental concern, such as severe pain, swelling or a damaged tooth, please telephone the practice directly so we can advise you and confirm availability.',
    expect: [
      'A phone conversation to understand what is happening.',
      'Guidance on next steps and whether an appointment can be arranged.',
      'Care focused on relieving discomfort and protecting your oral health.',
    ],
    faqs: [
      { q: 'Can I book an emergency online?', a: 'For urgent concerns, please call the practice so we can confirm availability with you directly.' },
      { q: 'What if the practice is closed?', a: 'If you have a serious medical emergency, such as difficulty breathing or swallowing, seek immediate medical attention.' },
    ],
  },
].map((s) => ({ prepare: [], urgent: false, visible: true, ...s }));

export const defaultContent: SiteContent = {
  practice: {
    name: 'ComfiDental',
    legalName: 'Comfidental Inc.',
    tagline: 'Comfort. Confidence. Care.',
    description: 'Gentle, personalised family dentistry in Belleville, St Michael, Barbados.',
    since: 2013,
  },
  announcement: { enabled: false, text: '' },
  hero: {
    eyebrow: 'Your family dentist in Barbados',
    title: 'A healthier smile starts with',
    highlight: 'comfort.',
    subtitle: 'Gentle, personalised dental care for you and your family.',
  },
  trust: ['Serving Barbados since 2013', 'Care for the whole family', 'Gentle, personalised dentistry'],
  comfort: {
    title: 'Your comfort comes first.',
    body: 'We understand that visiting the dentist can sometimes feel overwhelming. Our approach is centred on gentle care, clear communication and helping you feel comfortable throughout your visit.',
  },
  about: {
    title: 'Dentistry that feels calm, clear and kind.',
    intro: 'ComfiDental is a family dental practice in Belleville, St Michael. We focus on gentle care and helping every patient feel at ease.',
    values: [
      { title: 'Comfort at your pace', body: 'We take time to explain each step and pause whenever you need. Nervous patients are always welcome.' },
      { title: 'Gentle family dentistry', body: 'From a child’s first visit to ongoing care in later life, we look after every member of the family.' },
      { title: 'Clear communication', body: 'Plain language, honest options and room for your questions — before, during and after treatment.' },
      { title: 'Part of Barbados', body: 'Caring for patients from Belleville, St Michael since 2013.' },
    ],
  },
  contact: {
    phoneDisplay: '+1 (246) 622-6634',
    phoneE164: '+12466226634',
    addressLines: ['Alphonso House, Corner of 2nd Avenue Belleville & George Street', 'St Michael, Barbados'],
    email: null,
    directionsUrl: 'https://www.google.com/maps/search/?api=1&query=Belleville%2C+St+Michael%2C+Barbados',
  },
  booking: {
    intro: 'Choose the care you need and a time that suits you. Your appointment is reserved as soon as you confirm.',
    policy: 'If you need to change or cancel, please do so at least 24 hours before your appointment using your booking link, or call the practice.',
    confirmationNote: 'Please arrive 10 minutes early. Keep your booking reference — you will need it to change or cancel your appointment.',
  },
  privacy: {
    paragraphs: [
      'ComfiDental collects only the information needed to arrange your appointment: your name, telephone number, optional email address, the type of appointment and any short note you choose to add.',
      'Your information is used by the practice to manage your appointments and contact you about them. It is not sold or shared for marketing.',
      'Information is stored securely and access is limited to authorised practice staff. Activity in the staff system is logged.',
      'You may ask the practice to see, correct or delete the information it holds about you by calling the practice.',
      'Please do not include detailed medical information in the online booking note. Your dentist will discuss your health with you in person.',
    ],
  },
  services: defaultServices,
};
