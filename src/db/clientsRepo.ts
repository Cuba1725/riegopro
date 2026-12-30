import { getActiveDb } from './scope';
import type { Client, Property } from '../types/domain';
import { notifyLocalDataChanged } from '../services/syncEvents';
import { enqueueSyncDelete } from './syncQueue';

export interface CreateClientInput {
  name: string;
  phone: string;
  email?: string;
  notes?: string;
}

export interface CreatePropertyInput {
  clientId: string;
  label: string;
  address: string;
  locality: string;
  notes?: string;
}

export interface CreateClientWithPropertyInput extends CreateClientInput {
  property?: Omit<CreatePropertyInput, 'clientId'>;
}

/** Crea el cliente y su propiedad opcional en una sola transacción. */
export async function createClientWithProperty(
  input: CreateClientWithPropertyInput
): Promise<{ client: Client; property?: Property }> {
  const db = getActiveDb();
  const name = input.name.trim();
  if (!name) throw new Error('El nombre del cliente es obligatorio.');
  const address = input.property?.address.trim() ?? '';
  if (input.property && !address) {
    throw new Error('La dirección de la propiedad es obligatoria.');
  }
  const now = new Date().toISOString();
  const client: Client = {
    id: crypto.randomUUID(),
    name,
    phone: input.phone.trim(),
    email: input.email?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  const property = input.property
    ? {
        id: crypto.randomUUID(),
        clientId: client.id,
        label: input.property.label.trim() || 'Propiedad principal',
        address,
        locality: input.property.locality.trim(),
        notes: input.property.notes?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      }
    : undefined;

  await db.transaction('rw', db.clients, db.properties, async () => {
    await db.clients.add(client);
    if (property) await db.properties.add(property);
  });
  notifyLocalDataChanged();
  return { client, property };
}

export async function createClient(input: CreateClientInput): Promise<Client> {
  const db = getActiveDb();
  const name = input.name.trim();
  if (!name) {
    throw new Error('El nombre del cliente es obligatorio.');
  }
  const now = new Date().toISOString();
  const client: Client = {
    id: crypto.randomUUID(),
    name,
    phone: input.phone.trim(),
    email: input.email?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.clients.add(client);
  notifyLocalDataChanged();
  return client;
}

export async function updateClient(
  id: string,
  patch: Partial<CreateClientInput>
): Promise<Client> {
  const db = getActiveDb();
  const existing = await db.clients.get(id);
  if (!existing) {
    throw new Error('Cliente no encontrado.');
  }
  const updated: Client = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    phone: patch.phone !== undefined ? patch.phone.trim() : existing.phone,
    email: patch.email !== undefined ? patch.email.trim() || undefined : existing.email,
    notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
    updatedAt: new Date().toISOString(),
  };
  if (!updated.name) {
    throw new Error('El nombre del cliente es obligatorio.');
  }
  await db.clients.put(updated);
  notifyLocalDataChanged();
  return updated;
}

/**
 * Elimina el cliente y sus propiedades asociadas. Los servicios históricos
 * NO se borran porque conservan su snapshot (clientName, phone, address, locality).
 */
export async function deleteClient(id: string): Promise<void> {
  const db = getActiveDb();
  const propertyIds = await db.properties.where('clientId').equals(id).primaryKeys();
  await db.transaction('rw', db.clients, db.properties, async () => {
    await db.properties.where('clientId').equals(id).delete();
    await db.clients.delete(id);
  });
  await enqueueSyncDelete('clients', id);
  for (const propertyId of propertyIds) {
    await enqueueSyncDelete('properties', propertyId);
  }
}

export async function listClients(): Promise<Client[]> {
  const db = getActiveDb();
  const all = await db.clients.toArray();
  return all.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export async function getClient(id: string): Promise<Client | undefined> {
  const db = getActiveDb();
  return db.clients.get(id);
}

export async function createProperty(input: CreatePropertyInput): Promise<Property> {
  const db = getActiveDb();
  const address = input.address.trim();
  if (!address) {
    throw new Error('La dirección de la propiedad es obligatoria.');
  }
  const now = new Date().toISOString();
  const property: Property = {
    id: crypto.randomUUID(),
    clientId: input.clientId,
    label: input.label.trim() || 'Propiedad principal',
    address,
    locality: input.locality.trim(),
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.properties.add(property);
  notifyLocalDataChanged();
  return property;
}

export async function updateProperty(
  id: string,
  patch: Partial<Omit<CreatePropertyInput, 'clientId'>>
): Promise<Property> {
  const db = getActiveDb();
  const existing = await db.properties.get(id);
  if (!existing) {
    throw new Error('Propiedad no encontrada.');
  }
  const updated: Property = {
    ...existing,
    label: patch.label !== undefined ? patch.label.trim() || 'Propiedad principal' : existing.label,
    address: patch.address !== undefined ? patch.address.trim() : existing.address,
    locality: patch.locality !== undefined ? patch.locality.trim() : existing.locality,
    notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
    updatedAt: new Date().toISOString(),
  };
  if (!updated.address) {
    throw new Error('La dirección de la propiedad es obligatoria.');
  }
  await db.properties.put(updated);
  notifyLocalDataChanged();
  return updated;
}

export async function deleteProperty(id: string): Promise<void> {
  const db = getActiveDb();
  await db.properties.delete(id);
  await enqueueSyncDelete('properties', id);
}

export async function listPropertiesByClient(clientId: string): Promise<Property[]> {
  const db = getActiveDb();
  const items = await db.properties.where('clientId').equals(clientId).toArray();
  return items.sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

export async function countServicesForClient(clientId: string): Promise<number> {
  const db = getActiveDb();
  return db.services.where('clientId').equals(clientId).count();
}
