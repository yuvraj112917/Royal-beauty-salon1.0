export type ServiceCategory = 'Hair Atelier' | 'Skin & Facial' | 'Bridal & Makeup' | 'Nails & Rituals';

export interface SalonService {
  id: string;
  name: string;
  category: ServiceCategory;
  durationMin: number;
  price: number;
  description: string;
  specialistRole: string;
}

export interface Specialist {
  id: string;
  name: string;
  role: string;
  experienceYears: number;
  specialty: string;
  categories: ServiceCategory[];
}

export interface EditorialHighlight {
  id: string;
  category: ServiceCategory;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  startingPrice: number;
  durationRange: string;
}

export interface ClientReview {
  id: string;
  authorId?: string;
  author: string;
  serviceName: string;
  category: ServiceCategory;
  stylistName: string;
  rating: number;
  dateLabel: string;
  comment: string;
  photoUrl?: string;
  photoAlt?: string;
  verified: boolean;
  createdAtMs?: number;
}

export type BookingStatus = 'pending' | 'approved' | 'declined' | 'cancelled';

export interface BookingRecord {
  id: string;
  userId?: string;
  slotId: string;
  reference: string;
  serviceId: string;
  serviceName: string;
  category: ServiceCategory;
  price: number;
  durationMin: number;
  specialistId: string;
  specialistName: string;
  dateISO: string;
  dateLabel: string;
  timeSlot: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  notes?: string;
  status: BookingStatus;
  createdAtMs?: number;
}

export interface BookedSlotRecord {
  id: string;
  bookingId: string;
  userId: string;
  specialistId: string;
  dateISO: string;
  timeSlot: string;
}

export const BLUEPRINT_CONSTRAINTS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  referencePattern: /^RBS-[0-9]{4}$/,
  dateISOPattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  timeSlotPattern: /^[0-9]{2}:[0-9]{2}$/,
  clientNameMinLength: 2,
  clientNameMaxLength: 100,
  clientEmailMinLength: 5,
  clientEmailMaxLength: 160,
  clientPhoneMinLength: 7,
  clientPhoneMaxLength: 30,
  notesMaxLength: 500,
  authorMinLength: 2,
  authorMaxLength: 80,
  commentMinLength: 12,
  commentMaxLength: 1000,
  photoUrlMaxLength: 450000,
  photoAltMaxLength: 200,
} as const;

export function buildSlotId(specialistId: string, dateISO: string, timeSlot: string): string {
  return `${specialistId}_${dateISO}_${timeSlot.replace(':', '')}`;
}

export const SALON_IMAGES = {
  hero: '/src/assets/images/hero_royal_salon_1796280338094.jpg',
  hairAtelier: '/src/assets/images/service_hair_atelier_1796280338920.jpg',
  botanicalFacial: '/src/assets/images/service_botanical_facial_1796280339024.jpg',
  bridalGlam: '/src/assets/images/service_bridal_glam_1796280339489.jpg',
  reviewHair: '/src/assets/images/review_result_hair_1796280342307.jpg',
  reviewNails: '/src/assets/images/review_result_nails_1796280339749.jpg',
} as const;

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Hair Atelier',
  'Skin & Facial',
  'Bridal & Makeup',
  'Nails & Rituals',
];

export const EDITORIAL_HIGHLIGHTS: EditorialHighlight[] = [
  {
    id: 'highlight-hair',
    category: 'Hair Atelier',
    title: 'Architectural Cuts & Dimensional Color',
    subtitle: 'Bespoke silhouette shaping, ammonia-free glossing, and hand-painted balayage tailored to natural texture.',
    image: SALON_IMAGES.hairAtelier,
    imageAlt: 'Client with glossy dimensional brunette hair waves in minimalist daylight studio',
    startingPrice: 95,
    durationRange: '60–150 min',
  },
  {
    id: 'highlight-skin',
    category: 'Skin & Facial',
    title: 'Botanical Dermal Rituals',
    subtitle: 'Sculpting lymphatic gua sha, barrier-restorative cold-pressed serums, and quiet restorative rooms.',
    image: SALON_IMAGES.botanicalFacial,
    imageAlt: 'Minimalist marble facial tray with organic linen towels, amber serum bottle, and rose quartz gua sha',
    startingPrice: 135,
    durationRange: '60–90 min',
  },
  {
    id: 'highlight-bridal',
    category: 'Bridal & Makeup',
    title: 'Bridal & Editorial Styling',
    subtitle: 'Luminous skin-first complexion artistry and sculptural chignons built to photograph naturally in any light.',
    image: SALON_IMAGES.bridalGlam,
    imageAlt: 'Bride with luminous minimal makeup and sleek low chignon in ivory silk beside natural window light',
    startingPrice: 160,
    durationRange: '75–120 min',
  },
];

export const SALON_SERVICES: SalonService[] = [
  {
    id: 'srv-cut-blowout',
    name: 'Precision Haircut & Silk Blowout',
    category: 'Hair Atelier',
    durationMin: 60,
    price: 95,
    description: 'Detailed consultation, tailored wet-and-dry shaping, warm botanical scalp cleanse, and tension-dried finish.',
    specialistRole: 'Senior Stylist',
  },
  {
    id: 'srv-balayage',
    name: 'Lived-In Dimensional Balayage',
    category: 'Hair Atelier',
    durationMin: 150,
    price: 245,
    description: 'Custom hand-painted ribbons blended with bond-building glaze for seamless, low-maintenance grow-out.',
    specialistRole: 'Color Director',
  },
  {
    id: 'srv-gloss-keratin',
    name: 'Botanical Gloss & Keratin Infusion',
    category: 'Hair Atelier',
    durationMin: 90,
    price: 165,
    description: 'Formaldehyde-free smoothing treatment that seals the cuticle, tames humidity frizz, and restores mirror shine.',
    specialistRole: 'Senior Stylist',
  },
  {
    id: 'srv-sculpt-facial',
    name: 'Royal Sculpting Gua Sha Facial',
    category: 'Skin & Facial',
    durationMin: 75,
    price: 155,
    description: 'Deep enzymatic cleanse, buccal and lymphatic facial sculpting massage, and LED barrier recovery.',
    specialistRole: 'Lead Aesthetician',
  },
  {
    id: 'srv-hydro-calm',
    name: 'Cellular Hydration & Calm Therapy',
    category: 'Skin & Facial',
    durationMin: 60,
    price: 135,
    description: 'Cooling cryo-wand infusion with niacinamide and squalane to replenish dehydrated or sensitive skin.',
    specialistRole: 'Lead Aesthetician',
  },
  {
    id: 'srv-bridal-trial',
    name: 'Bridal Hair & Makeup Preview',
    category: 'Bridal & Makeup',
    durationMin: 120,
    price: 280,
    description: 'Unhurried two-hour studio session mapping veil placement, timeless silhouette, and waterproof skin finish.',
    specialistRole: 'Bridal Artist',
  },
  {
    id: 'srv-editorial-makeup',
    name: 'Soft-Focus Event Makeup',
    category: 'Bridal & Makeup',
    durationMin: 60,
    price: 160,
    description: 'Weightless complexion balancing, custom lash placement, and refined neutral tones for evening or portraits.',
    specialistRole: 'Bridal Artist',
  },
  {
    id: 'srv-biab-manicure',
    name: 'Russian Cuticle & Sheer Builder Manicure',
    category: 'Nails & Rituals',
    durationMin: 60,
    price: 85,
    description: 'Precision dry e-file cuticle refinement with strengthening sheer-neutral builder gel and warm stone balm.',
    specialistRole: 'Nail Specialist',
  },
  {
    id: 'srv-silk-pedicure',
    name: 'Alabaster Restorative Pedicure',
    category: 'Nails & Rituals',
    durationMin: 60,
    price: 95,
    description: 'Mineral salt soak, gentle volcanic pumice smoothing, botanical oil wrap, and breathable high-gloss polish.',
    specialistRole: 'Nail Specialist',
  },
];

export const SPECIALISTS: Specialist[] = [
  {
    id: 'spec-elena',
    name: 'Elena Vance',
    role: 'Creative Hair Director',
    experienceYears: 11,
    specialty: 'Architectural cuts & lived-in dimensional color',
    categories: ['Hair Atelier'],
  },
  {
    id: 'spec-maya',
    name: 'Maya Lin',
    role: 'Lead Dermal Aesthetician',
    experienceYears: 9,
    specialty: 'Buccal sculpting & botanical barrier therapy',
    categories: ['Skin & Facial'],
  },
  {
    id: 'spec-sofia',
    name: 'Sofia Laurent',
    role: 'Bridal & Editorial Artist',
    experienceYears: 8,
    specialty: 'Luminous skin finishes & modern chignons',
    categories: ['Bridal & Makeup', 'Hair Atelier'],
  },
  {
    id: 'spec-claire',
    name: 'Claire Moreau',
    role: 'Master Nail Specialist',
    experienceYears: 7,
    specialty: 'Structured sheer builder gel & restorative rituals',
    categories: ['Nails & Rituals'],
  },
];

export const TIME_SLOTS = [
  '09:30',
  '11:00',
  '12:30',
  '14:00',
  '15:30',
  '17:00',
  '18:30',
];

export const INITIAL_REVIEWS: ClientReview[] = [
  {
    id: 'rev-1',
    author: 'Hannah Mercer',
    serviceName: 'Lived-In Dimensional Balayage',
    category: 'Hair Atelier',
    stylistName: 'Elena Vance',
    rating: 5,
    dateLabel: 'November 2026',
    comment: 'Elena mapped warm caramel dimension around my natural base without harsh lines. Three weeks later it still catches natural light like silk and feels healthier than before.',
    photoUrl: SALON_IMAGES.reviewHair,
    photoAlt: 'Client hair result showing sleek blowout with warm caramel highlights',
    verified: true,
  },
  {
    id: 'rev-2',
    author: 'Nadia Patel',
    serviceName: 'Russian Cuticle & Sheer Builder Manicure',
    category: 'Nails & Rituals',
    stylistName: 'Claire Moreau',
    rating: 5,
    dateLabel: 'November 2026',
    comment: 'The calmest hour of my month. Claire shaped an effortless milky-almond profile with zero lifting after three weeks of daily typing.',
    photoUrl: SALON_IMAGES.reviewNails,
    photoAlt: 'Close-up of sheer milky-neutral almond manicure resting on pale travertine marble',
    verified: true,
  },
  {
    id: 'rev-3',
    author: 'Camille Brooks',
    serviceName: 'Bridal Hair & Makeup Preview',
    category: 'Bridal & Makeup',
    stylistName: 'Sofia Laurent',
    rating: 5,
    dateLabel: 'October 2026',
    comment: 'Sofia listened to every detail—she built a sleek low chignon and weightless complexion finish that looked completely natural in person and in studio portraits.',
    photoUrl: SALON_IMAGES.bridalGlam,
    photoAlt: 'Bridal preview portrait featuring dewy minimalist makeup and sleek low chignon',
    verified: true,
  },
  {
    id: 'rev-4',
    author: 'Lauren Takahashi',
    serviceName: 'Precision Haircut & Silk Blowout',
    category: 'Hair Atelier',
    stylistName: 'Elena Vance',
    rating: 5,
    dateLabel: 'October 2026',
    comment: 'No rushed chatter or cluttered mirrors—just quiet daylight, thoughtful dry-cutting around my collarbone, and waves that held softly for days.',
    photoUrl: SALON_IMAGES.hairAtelier,
    photoAlt: 'Client portrait displaying soft dimensional waves after precision cut and silk blowout',
    verified: true,
  },
  {
    id: 'rev-5',
    author: 'Grace Okafor',
    serviceName: 'Royal Sculpting Gua Sha Facial',
    category: 'Skin & Facial',
    stylistName: 'Maya Lin',
    rating: 5,
    dateLabel: 'September 2026',
    comment: 'My skin barrier was reactive from travel and dry air. Maya adjusted every botanical serum step on the spot; the jawline sculpting relieved tension I carried for months.',
    photoUrl: SALON_IMAGES.botanicalFacial,
    photoAlt: 'Facial treatment suite tray with organic linen towels and botanical facial oil',
    verified: true,
  },
];
