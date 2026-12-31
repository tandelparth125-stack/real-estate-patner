export type PropertyType = 'flat' | 'row_house' | 'bungalow' | 'land';
export type ClientPropertyType = PropertyType | 'any';
export type PropertyStatus = 'available' | 'reserved' | 'sold';
export type LanguageCode = 'en' | 'gu';
export type ClientPurpose = 'buy' | 'invest' | 'rent';
export type ClientUrgency = 'hot' | 'warm' | 'cold';
export type ClientStage = 'new' | 'contacted' | 'site_visit' | 'negotiation' | 'closed' | 'lost';
export type ReminderPriority = 'high' | 'medium' | 'low';
export type ReminderStatus = 'pending' | 'completed' | 'cancelled';

export type NavTab = 'intake' | 'clients' | 'properties' | 'reminders';

export interface PropertyRecord {
  id: string;
  ownerId: string;
  code: string;
  title: string;
  propertyType: PropertyType;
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
  status: PropertyStatus;
  highlights: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ClientRecord {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  preferredLanguage: LanguageCode;
  propertyType: ClientPropertyType;
  location: string;
  bhk: number;
  budgetMinLakhs: number;
  budgetMaxLakhs: number;
  purpose: ClientPurpose;
  urgency: ClientUrgency;
  stage: ClientStage;
  rawInput: string;
  interactionSummary: string;
  notes: string;
  matchedPropertyIds: string[];
  whatsappSummaryEn: string;
  whatsappSummaryGu: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReminderRecord {
  id: string;
  ownerId: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  dueDate: string;
  dueTime: string;
  reason: string;
  priority: ReminderPriority;
  status: ReminderStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MatchedPropertyResult {
  propertyId: string;
  reason: string;
}

export interface ExtractedLeadResult {
  clientName: string;
  phone: string;
  preferredLanguage: LanguageCode;
  propertyType: ClientPropertyType;
  location: string;
  bhk: number;
  budgetMinLakhs: number;
  budgetMaxLakhs: number;
  purpose: ClientPurpose;
  urgency: ClientUrgency;
  interactionSummary: string;
  notes: string;
  followUpDate: string;
  followUpTime: string;
  followUpPriority: ReminderPriority;
  followUpReason: string;
  matchedProperties: MatchedPropertyResult[];
  whatsappSummaryEn: string;
  whatsappSummaryGu: string;
}

export const PROPERTY_TYPE_LABELS: Record<ClientPropertyType, string> = {
  flat: 'Flat',
  row_house: 'Row House',
  bungalow: 'Bungalow',
  land: 'Land',
  any: 'Any Type',
};

export const PROPERTY_STATUS_LABELS: Record<PropertyStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  sold: 'Sold',
};

export const CLIENT_STAGE_LABELS: Record<ClientStage, string> = {
  new: 'New Lead',
  contacted: 'Contacted',
  site_visit: 'Site Visit',
  negotiation: 'Negotiation',
  closed: 'Closed',
  lost: 'Lost',
};

export const URGENCY_LABELS: Record<ClientUrgency, string> = {
  hot: 'Hot',
  warm: 'Warm',
  cold: 'Cold',
};

export const PURPOSE_LABELS: Record<ClientPurpose, string> = {
  buy: 'Buy',
  invest: 'Invest',
  rent: 'Rent',
};

export function formatPriceINR(lakhs: number): string {
  if (!Number.isFinite(lakhs) || lakhs <= 0) return 'On Request';
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '')} Cr`;
  }
  return `₹${lakhs % 1 === 0 ? lakhs.toFixed(0) : lakhs.toFixed(1)} L`;
}

export function formatBudgetRange(minLakhs: number, maxLakhs: number): string {
  if (minLakhs <= 0 && maxLakhs <= 0) return 'Flexible Budget';
  if (minLakhs <= 0) return `Up to ${formatPriceINR(maxLakhs)}`;
  if (maxLakhs <= minLakhs) return formatPriceINR(minLakhs);
  return `${formatPriceINR(minLakhs)} – ${formatPriceINR(maxLakhs)}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatFriendlyDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const today = getTodayIsoDate();
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const label = dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  if (isoDate === today) return `Today, ${label}`;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  if (isoDate === tIso) return `Tomorrow, ${label}`;
  return label;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  let formatted = digits;
  if (digits.length === 10) {
    formatted = `91${digits}`;
  }
  const encoded = encodeURIComponent(message);
  return formatted ? `https://wa.me/${formatted}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function sanitizeText(value: string, maxLen: number): string {
  return (value || '').trim().slice(0, maxLen);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}
