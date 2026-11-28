/** All service copy is PROVISIONAL and subject to clinical approval by the practice. */
export interface Service {
  slug: string;
  name: string;
  summary: string;
  bookingType: string;
  intro: string;
  expect: string[];
  prepare?: string[];
  faqs: { q: string; a: string }[];
  urgent?: boolean;
}

export const services: Service[] = [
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
];

export const bookingTypes = [
  { id: 'checkup', label: 'Check-up & Cleaning', hint: 'Routine examination and clean' },
  { id: 'filling', label: 'Filling', hint: 'Repair a tooth' },
  { id: 'whitening', label: 'Teeth Whitening', hint: 'Consultation and treatment' },
  { id: 'children', label: 'Children’s Dentistry', hint: 'For growing smiles' },
  { id: 'emergency', label: 'Emergency Dental Concern', hint: 'Please call for urgent availability' },
  { id: 'other', label: 'Other / Not sure', hint: 'We will help you decide' },
];

export const getService = (slug?: string) => services.find((s) => s.slug === slug);
