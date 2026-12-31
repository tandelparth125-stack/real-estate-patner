import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { STARTER_PROPERTIES } from '../data/sampleProperties';
import {
  type ClientRecord,
  type PropertyRecord,
  type ReminderRecord,
  generateSafeId,
  sanitizeText,
} from '../types/crm';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof val.toMillis === 'function') {
    return (val.toMillis as () => number)();
  }
  return Date.now();
}

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

// --- Real-time Subscriptions (bounded, owner-scoped) ---

export function subscribeProperties(
  ownerId: string,
  onData: (items: PropertyRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const colPath = 'properties';
  const q = query(collection(db, colPath), where('ownerId', '==', ownerId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items: PropertyRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || ownerId),
          code: String(data.code || ''),
          title: String(data.title || ''),
          propertyType: data.propertyType || 'flat',
          location: String(data.location || ''),
          city: String(data.city || ''),
          bhk: Number(data.bhk || 0),
          priceLakhs: Number(data.priceLakhs || 0),
          areaSqFt: Number(data.areaSqFt || 0),
          possession: String(data.possession || ''),
          description: String(data.description || ''),
          descriptionGu: String(data.descriptionGu || ''),
          listingUrl: String(data.listingUrl || ''),
          imageUrl: String(data.imageUrl || ''),
          status: data.status || 'available',
          highlights: Array.isArray(data.highlights) ? data.highlights.slice(0, 8).map(String) : [],
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeClients(
  ownerId: string,
  onData: (items: ClientRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const colPath = 'clients';
  const q = query(collection(db, colPath), where('ownerId', '==', ownerId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items: ClientRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || ownerId),
          name: String(data.name || ''),
          phone: String(data.phone || ''),
          preferredLanguage: data.preferredLanguage === 'gu' ? 'gu' : 'en',
          propertyType: data.propertyType || 'any',
          location: String(data.location || ''),
          bhk: Number(data.bhk || 0),
          budgetMinLakhs: Number(data.budgetMinLakhs || 0),
          budgetMaxLakhs: Number(data.budgetMaxLakhs || 0),
          purpose: data.purpose || 'buy',
          urgency: data.urgency || 'warm',
          stage: data.stage || 'new',
          rawInput: String(data.rawInput || ''),
          interactionSummary: String(data.interactionSummary || ''),
          notes: String(data.notes || ''),
          matchedPropertyIds: Array.isArray(data.matchedPropertyIds)
            ? data.matchedPropertyIds.slice(0, 10).map(String)
            : [],
          whatsappSummaryEn: String(data.whatsappSummaryEn || ''),
          whatsappSummaryGu: String(data.whatsappSummaryGu || ''),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeReminders(
  ownerId: string,
  onData: (items: ReminderRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const colPath = 'reminders';
  const q = query(collection(db, colPath), where('ownerId', '==', ownerId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items: ReminderRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || ownerId),
          clientId: String(data.clientId || ''),
          clientName: String(data.clientName || ''),
          clientPhone: String(data.clientPhone || ''),
          dueDate: String(data.dueDate || ''),
          dueTime: String(data.dueTime || '11:00'),
          reason: String(data.reason || ''),
          priority: data.priority || 'medium',
          status: data.status || 'pending',
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      items.sort((a, b) => {
        if (a.status !== b.status) {
          if (a.status === 'pending') return -1;
          if (b.status === 'pending') return 1;
        }
        return `${a.dueDate} ${a.dueTime}`.localeCompare(`${b.dueDate} ${b.dueTime}`);
      });
      onData(items);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

// --- Property Mutations ---

export async function createProperty(
  ownerId: string,
  input: Omit<PropertyRecord, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>
): Promise<string> {
  const id = generateSafeId('prop');
  const path = `properties/${id}`;
  try {
    await setDoc(doc(db, 'properties', id), {
      ownerId,
      code: sanitizeText(input.code, 32) || 'PR-NEW',
      title: sanitizeText(input.title, 120),
      propertyType: input.propertyType,
      location: sanitizeText(input.location, 100),
      city: sanitizeText(input.city, 60),
      bhk: clampNumber(Math.round(input.bhk), 0, 20),
      priceLakhs: clampNumber(input.priceLakhs, 0, 100000),
      areaSqFt: clampNumber(Math.round(input.areaSqFt), 0, 10000000),
      possession: sanitizeText(input.possession, 60),
      description: sanitizeText(input.description, 800),
      descriptionGu: sanitizeText(input.descriptionGu, 1200),
      listingUrl: sanitizeText(input.listingUrl, 300),
      imageUrl: sanitizeText(input.imageUrl, 300),
      status: input.status,
      highlights: input.highlights
        .map((h) => sanitizeText(h, 60))
        .filter(Boolean)
        .slice(0, 8),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePropertyDetails(
  id: string,
  input: Pick<
    PropertyRecord,
    | 'code'
    | 'title'
    | 'propertyType'
    | 'location'
    | 'city'
    | 'bhk'
    | 'priceLakhs'
    | 'areaSqFt'
    | 'possession'
    | 'description'
    | 'descriptionGu'
    | 'listingUrl'
    | 'imageUrl'
    | 'highlights'
  >
): Promise<void> {
  const path = `properties/${id}`;
  try {
    await updateDoc(doc(db, 'properties', id), {
      code: sanitizeText(input.code, 32) || 'PR-NEW',
      title: sanitizeText(input.title, 120),
      propertyType: input.propertyType,
      location: sanitizeText(input.location, 100),
      city: sanitizeText(input.city, 60),
      bhk: clampNumber(Math.round(input.bhk), 0, 20),
      priceLakhs: clampNumber(input.priceLakhs, 0, 100000),
      areaSqFt: clampNumber(Math.round(input.areaSqFt), 0, 10000000),
      possession: sanitizeText(input.possession, 60),
      description: sanitizeText(input.description, 800),
      descriptionGu: sanitizeText(input.descriptionGu, 1200),
      listingUrl: sanitizeText(input.listingUrl, 300),
      imageUrl: sanitizeText(input.imageUrl, 300),
      highlights: input.highlights
        .map((h) => sanitizeText(h, 60))
        .filter(Boolean)
        .slice(0, 8),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePropertyStatus(
  id: string,
  status: PropertyRecord['status']
): Promise<void> {
  const path = `properties/${id}`;
  try {
    await updateDoc(doc(db, 'properties', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeProperty(id: string): Promise<void> {
  const path = `properties/${id}`;
  try {
    await deleteDoc(doc(db, 'properties', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Explicit user action to load 8 sample properties (<= 10 docs, strictly guarded)
export async function seedStarterProperties(ownerId: string): Promise<number> {
  const batch = writeBatch(db);
  for (const p of STARTER_PROPERTIES) {
    const id = `${p.id}-${ownerId.slice(0, 8)}`.replace(/[^a-zA-Z0-9_-]/g, '');
    batch.set(doc(db, 'properties', id), {
      ownerId,
      code: p.code,
      title: p.title,
      propertyType: p.propertyType,
      location: p.location,
      city: p.city,
      bhk: p.bhk,
      priceLakhs: p.priceLakhs,
      areaSqFt: p.areaSqFt,
      possession: p.possession,
      description: p.description,
      descriptionGu: p.descriptionGu,
      listingUrl: p.listingUrl,
      imageUrl: p.imageUrl,
      status: p.status,
      highlights: p.highlights.slice(0, 8),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return STARTER_PROPERTIES.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'properties');
  }
}

// --- Client Mutations ---

export async function createClientWithReminder(
  ownerId: string,
  clientInput: Omit<ClientRecord, 'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'>,
  reminderInput?: {
    dueDate: string;
    dueTime: string;
    reason: string;
    priority: ReminderRecord['priority'];
  }
): Promise<{ clientId: string; reminderId?: string }> {
  const clientId = generateSafeId('cli');
  const minBudget = clampNumber(clientInput.budgetMinLakhs, 0, 100000);
  const maxBudget = clampNumber(Math.max(minBudget, clientInput.budgetMaxLakhs), minBudget, 100000);

  try {
    await setDoc(doc(db, 'clients', clientId), {
      ownerId,
      name: sanitizeText(clientInput.name, 100) || 'Prospective Client',
      phone: sanitizeText(clientInput.phone, 30),
      preferredLanguage: clientInput.preferredLanguage,
      propertyType: clientInput.propertyType,
      location: sanitizeText(clientInput.location, 120),
      bhk: clampNumber(Math.round(clientInput.bhk), 0, 20),
      budgetMinLakhs: minBudget,
      budgetMaxLakhs: maxBudget,
      purpose: clientInput.purpose,
      urgency: clientInput.urgency,
      stage: clientInput.stage,
      rawInput: sanitizeText(clientInput.rawInput, 4000),
      interactionSummary: sanitizeText(clientInput.interactionSummary, 1000),
      notes: sanitizeText(clientInput.notes, 2000),
      matchedPropertyIds: clientInput.matchedPropertyIds.slice(0, 10),
      whatsappSummaryEn: sanitizeText(clientInput.whatsappSummaryEn, 3000),
      whatsappSummaryGu: sanitizeText(clientInput.whatsappSummaryGu, 4000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clients/${clientId}`);
  }

  if (reminderInput && /^\d{4}-\d{2}-\d{2}$/.test(reminderInput.dueDate)) {
    const reminderId = generateSafeId('rem');
    const dueTime = /^\d{2}:\d{2}$/.test(reminderInput.dueTime) ? reminderInput.dueTime : '11:00';
    try {
      await setDoc(doc(db, 'reminders', reminderId), {
        ownerId,
        clientId,
        clientName: sanitizeText(clientInput.name, 100) || 'Prospective Client',
        clientPhone: sanitizeText(clientInput.phone, 30),
        dueDate: reminderInput.dueDate,
        dueTime,
        reason: sanitizeText(reminderInput.reason, 400) || 'Follow up on property shortlist',
        priority: reminderInput.priority,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { clientId, reminderId };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reminders/${reminderId}`);
    }
  }

  return { clientId };
}

export async function updateClientStage(id: string, stage: ClientRecord['stage']): Promise<void> {
  const path = `clients/${id}`;
  try {
    await updateDoc(doc(db, 'clients', id), {
      stage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClientDetails(
  id: string,
  input: Pick<
    ClientRecord,
    | 'name'
    | 'phone'
    | 'preferredLanguage'
    | 'propertyType'
    | 'location'
    | 'bhk'
    | 'budgetMinLakhs'
    | 'budgetMaxLakhs'
    | 'purpose'
    | 'urgency'
    | 'notes'
    | 'interactionSummary'
  >
): Promise<void> {
  const path = `clients/${id}`;
  const minBudget = clampNumber(input.budgetMinLakhs, 0, 100000);
  const maxBudget = clampNumber(Math.max(minBudget, input.budgetMaxLakhs), minBudget, 100000);
  try {
    await updateDoc(doc(db, 'clients', id), {
      name: sanitizeText(input.name, 100) || 'Prospective Client',
      phone: sanitizeText(input.phone, 30),
      preferredLanguage: input.preferredLanguage,
      propertyType: input.propertyType,
      location: sanitizeText(input.location, 120),
      bhk: clampNumber(Math.round(input.bhk), 0, 20),
      budgetMinLakhs: minBudget,
      budgetMaxLakhs: maxBudget,
      purpose: input.purpose,
      urgency: input.urgency,
      notes: sanitizeText(input.notes, 2000),
      interactionSummary: sanitizeText(input.interactionSummary, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClientWhatsAppAndMatches(
  id: string,
  input: {
    matchedPropertyIds: string[];
    whatsappSummaryEn: string;
    whatsappSummaryGu: string;
  }
): Promise<void> {
  const path = `clients/${id}`;
  try {
    await updateDoc(doc(db, 'clients', id), {
      matchedPropertyIds: input.matchedPropertyIds.slice(0, 10),
      whatsappSummaryEn: sanitizeText(input.whatsappSummaryEn, 3000),
      whatsappSummaryGu: sanitizeText(input.whatsappSummaryGu, 4000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeClient(id: string): Promise<void> {
  const path = `clients/${id}`;
  try {
    await deleteDoc(doc(db, 'clients', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Reminder Mutations ---

export async function createReminder(
  ownerId: string,
  input: {
    clientId: string;
    clientName: string;
    clientPhone: string;
    dueDate: string;
    dueTime: string;
    reason: string;
    priority: ReminderRecord['priority'];
  }
): Promise<string> {
  const id = generateSafeId('rem');
  const path = `reminders/${id}`;
  const dueTime = /^\d{2}:\d{2}$/.test(input.dueTime) ? input.dueTime : '11:00';
  try {
    await setDoc(doc(db, 'reminders', id), {
      ownerId,
      clientId: input.clientId,
      clientName: sanitizeText(input.clientName, 100),
      clientPhone: sanitizeText(input.clientPhone, 30),
      dueDate: input.dueDate,
      dueTime,
      reason: sanitizeText(input.reason, 400) || 'Follow up with client',
      priority: input.priority,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReminderSchedule(
  id: string,
  input: Pick<ReminderRecord, 'dueDate' | 'dueTime' | 'reason' | 'priority'>
): Promise<void> {
  const path = `reminders/${id}`;
  const dueTime = /^\d{2}:\d{2}$/.test(input.dueTime) ? input.dueTime : '11:00';
  try {
    await updateDoc(doc(db, 'reminders', id), {
      dueDate: input.dueDate,
      dueTime,
      reason: sanitizeText(input.reason, 400) || 'Follow up with client',
      priority: input.priority,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateReminderStatus(
  id: string,
  status: ReminderRecord['status']
): Promise<void> {
  const path = `reminders/${id}`;
  try {
    await updateDoc(doc(db, 'reminders', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeReminder(id: string): Promise<void> {
  const path = `reminders/${id}`;
  try {
    await deleteDoc(doc(db, 'reminders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
