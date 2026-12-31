import { PropertyRecord } from '../types/crm';

export const PROPERTY_IMAGES = {
  flat: '/src/assets/images/prop_flat_luxury_1798746998765.jpg',
  row_house: '/src/assets/images/prop_rowhouse_modern_1798746998786.jpg',
  bungalow: '/src/assets/images/prop_bungalow_estate_1798746999377.jpg',
  land: '/src/assets/images/prop_land_plot_1798746998864.jpg',
  penthouse: '/src/assets/images/prop_penthouse_terrace_1798746998924.jpg',
};

export interface SeedPropertyInput {
  id: string;
  code: string;
  title: string;
  propertyType: PropertyRecord['propertyType'];
  location: string;
  city: string;
  bhk: number;
  priceLakhs: number;
  areaSqFt: number;
  possession: string;
  description: string;
  descriptionGu: string;
  listingUrl: string;
  imageUrl: string;
  status: PropertyRecord['status'];
  highlights: string[];
}

export const STARTER_PROPERTIES: SeedPropertyInput[] = [
  {
    id: 'pr-101',
    code: 'PR-101',
    title: 'Aurelia Sky Residency',
    propertyType: 'flat',
    location: 'Vesu',
    city: 'Surat',
    bhk: 3,
    priceLakhs: 86,
    areaSqFt: 1920,
    possession: 'Ready to Move',
    description: 'Sunlit corner 3 BHK flat with wide deck balcony, Italian marble living room, two covered parking bays, and rooftop clubhouse.',
    descriptionGu: 'વેસુમાં વિશાળ બાલ્કની, ઇટાલિયન માર્બલ લિવિંગ રૂમ, 2 કવર્ડ પાર્કિંગ અને ક્લબહાઉસ સાથેનો તૈયાર 3 BHK ફ્લેટ.',
    listingUrl: 'https://pr369.in/properties/PR-101',
    imageUrl: PROPERTY_IMAGES.flat,
    status: 'available',
    highlights: ['Corner Balcony', '2 Covered Parking', 'RERA Approved', 'Clubhouse'],
  },
  {
    id: 'pr-102',
    code: 'PR-102',
    title: 'Saffron Courtyard Row House',
    propertyType: 'row_house',
    location: 'Pal',
    city: 'Surat',
    bhk: 3,
    priceLakhs: 128,
    areaSqFt: 2450,
    possession: 'Ready to Move',
    description: 'Contemporary gated row house featuring private entrance garden, wooden louvered balcony, modular kitchen, and quiet 24-unit enclave.',
    descriptionGu: 'પાલમાં પ્રાઇવેટ ગાર્ડન, મોડ્યુલર કિચન અને શાંત ગેટેડ સોસાયટીમાં આધુનિક 3 BHK રો-હાઉસ.',
    listingUrl: 'https://pr369.in/properties/PR-102',
    imageUrl: PROPERTY_IMAGES.row_house,
    status: 'available',
    highlights: ['Gated Enclave', 'Front Garden', 'Solar Ready', '24x7 Security'],
  },
  {
    id: 'pr-103',
    code: 'PR-103',
    title: 'Vraj Heritage Bungalow',
    propertyType: 'bungalow',
    location: 'Sindhu Bhavan Road',
    city: 'Ahmedabad',
    bhk: 4,
    priceLakhs: 420,
    areaSqFt: 4800,
    possession: 'Ready to Move',
    description: 'Independent 4 BHK travertine bungalow with double-height glass living pavilion, private lawn courtyard, and staff quarters.',
    descriptionGu: 'સિંધુ ભવન રોડ પર ડબલ-હાઇટ ગ્લાસ લિવિંગ રૂમ, પ્રાઇવેટ લોન ગાર્ડન અને લક્ઝરી ફિનિશિંગ સાથેનો 4 BHK બંગલો.',
    listingUrl: 'https://pr369.in/properties/PR-103',
    imageUrl: PROPERTY_IMAGES.bungalow,
    status: 'available',
    highlights: ['Private Lawn', 'Double-Height Living', '4 Car Parking', 'Vaastu Facing'],
  },
  {
    id: 'pr-104',
    code: 'PR-104',
    title: 'Greenfield NA Corner Plot',
    propertyType: 'land',
    location: 'Dumas Road',
    city: 'Surat',
    bhk: 0,
    priceLakhs: 95,
    areaSqFt: 3200,
    possession: 'Immediate Title',
    description: 'Clear-title leveled NA residential corner plot with boundary wall, 60 ft wide paved avenue access, and underground utilities ready.',
    descriptionGu: 'ડુમસ રોડ પર ક્લિયર ટાઇટલ NA કોર્નર પ્લોટ, બાઉન્ડ્રી વોલ અને 60 ફૂટ રોડ કનેક્ટિવિટી સાથે તરત કબજો.',
    listingUrl: 'https://pr369.in/properties/PR-104',
    imageUrl: PROPERTY_IMAGES.land,
    status: 'available',
    highlights: ['NA Clear Title', 'Corner Plot', '60 ft Road', 'Boundary Wall'],
  },
  {
    id: 'pr-105',
    code: 'PR-105',
    title: 'Solstice Sky Villa Terrace',
    propertyType: 'flat',
    location: 'Ambli-Bopal',
    city: 'Ahmedabad',
    bhk: 4,
    priceLakhs: 285,
    areaSqFt: 3450,
    possession: 'Jun 2027',
    description: 'Expansive 4 BHK sky-villa apartment with landscaped private terrace overlooking the skyline, private elevator foyer, and concierge.',
    descriptionGu: 'આંબલી-બોપલમાં પ્રાઇવેટ ટેરેસ, પ્રાઇવેટ લિફ્ટ ફોયર અને શહેરના સુંદર નજારા સાથેનો 4 BHK સ્કાય વિલા ફ્લેટ.',
    listingUrl: 'https://pr369.in/properties/PR-105',
    imageUrl: PROPERTY_IMAGES.penthouse,
    status: 'available',
    highlights: ['Private Terrace', 'Private Lift', 'EV Charging', 'Concierge'],
  },
  {
    id: 'pr-106',
    code: 'PR-106',
    title: 'Marigold Enclave Flat',
    propertyType: 'flat',
    location: 'Adajan',
    city: 'Surat',
    bhk: 2,
    priceLakhs: 54,
    areaSqFt: 1240,
    possession: 'Ready to Move',
    description: 'Well-ventilated 2 BHK family apartment close to top schools, garden park, and main BRTS corridor with low maintenance.',
    descriptionGu: 'અડાજણમાં સ્કૂલ અને ગાર્ડનની નજીક, ઉત્તમ હવા-ઉજાસ સાથેનો 2 BHK ફેમિલી ફ્લેટ.',
    listingUrl: 'https://pr369.in/properties/PR-106',
    imageUrl: PROPERTY_IMAGES.flat,
    status: 'available',
    highlights: ['East Facing', 'Near Schools', 'Covered Parking', 'Ready'],
  },
  {
    id: 'pr-107',
    code: 'PR-107',
    title: 'Verandah Woods Row House',
    propertyType: 'row_house',
    location: 'Gotri',
    city: 'Vadodara',
    bhk: 4,
    priceLakhs: 112,
    areaSqFt: 2680,
    possession: 'Dec 2026',
    description: 'Spacious 4 BHK duplex row house in a tree-lined residential pocket with home office room, terrace pergola, and rainwater harvesting.',
    descriptionGu: 'ગોત્રી, વડોદરામાં હોમ ઓફિસ રૂમ અને ટેરેસ પરગોલા સાથેનું વિશાળ 4 BHK ડુપ્લેક્સ રો-હાઉસ.',
    listingUrl: 'https://pr369.in/properties/PR-107',
    imageUrl: PROPERTY_IMAGES.row_house,
    status: 'available',
    highlights: ['Duplex Layout', 'Home Office', 'Terrace Pergola', 'Low Density'],
  },
  {
    id: 'pr-108',
    code: 'PR-108',
    title: 'Shilp Investment Land Parcel',
    propertyType: 'land',
    location: 'Sanand',
    city: 'Ahmedabad',
    bhk: 0,
    priceLakhs: 145,
    areaSqFt: 6500,
    possession: 'Immediate Title',
    description: 'High-appreciation weekend-villa NA plot near Sanand highway enclave with gated approach, plantation avenues, and water connection.',
    descriptionGu: 'સાણંદ હાઇવે નજીક વીકેન્ડ વિલા અને રોકાણ માટે ઉત્તમ 6500 ચો.ફૂટનો NA પ્લોટ.',
    listingUrl: 'https://pr369.in/properties/PR-108',
    imageUrl: PROPERTY_IMAGES.land,
    status: 'available',
    highlights: ['High Appreciation', 'Gated Approach', 'Water Line', 'Clear Title'],
  },
];

export const SAMPLE_INTAKE_PRESETS = [
  {
    id: 'preset-gu',
    label: 'Gujarati Voice Note',
    language: 'gu' as const,
    text: 'નમસ્તે, હમણાં રાજેશભાઈ પટેલ સાથે ફોન પર વાત થઈ. તેમનો નંબર +91 98251 44210 છે. તેમને સુરતના વેસુ કે પાલ વિસ્તારમાં 3 BHK ફ્લેટ અથવા રો-હાઉસ જોઈએ છે, બજેટ લગભગ 80 લાખ થી 1.30 કરોડ સુધી છે. તેઓ પરિવાર સાથે આ શનિવારે સાઈટ વિઝિટ કરવા માંગે છે, એટલે કાલે સવારે 11 વાગ્યે ફોલો-અપ કરવો. ગુજરાતીમાં વોટ્સએપ ડિટેલ્સ મોકલજો.',
  },
  {
    id: 'preset-en',
    label: 'English Buyer Call',
    language: 'en' as const,
    text: 'Spoke with Meera Shah (+91 98980 22194). Looking for a 4 BHK bungalow or luxury sky villa flat in Ahmedabad near Sindhu Bhavan Road or Ambli-Bopal. Budget is ₹2.5 Cr to ₹4.5 Cr for self-use. Ready to move preferred. Please follow up in 2 days and share shortlist links on WhatsApp in English.',
  },
  {
    id: 'preset-land',
    label: 'Land Investor Inquiry',
    language: 'en' as const,
    text: 'Walk-in client Karan Mehta, phone 97240 61883. Wants a clear-title NA residential or investment land plot in Dumas Road Surat or Sanand Ahmedabad, budget around 85 lakh to 1.5 crore. Wants to compare ROI options and speak next Tuesday afternoon.',
  },
];

export function buildPreviewProperties(): PropertyRecord[] {
  const now = Date.now();
  return STARTER_PROPERTIES.map((p) => ({
    ...p,
    ownerId: 'preview',
    createdAtMs: now,
    updatedAtMs: now,
  }));
}
