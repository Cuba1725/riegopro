import type { Client, Property, ServiceRecord } from '../types/domain';

export function applyClientSelection(
  service: ServiceRecord,
  client?: Client
): ServiceRecord {
  return {
    ...service,
    clientId: client?.id ?? '',
    clientName: client?.name ?? '',
    phone: client?.phone ?? '',
    propertyId: undefined,
    propertyLabel: undefined,
    address: '',
    locality: '',
  };
}

export function applyPropertySelection(
  service: ServiceRecord,
  property?: Property
): ServiceRecord {
  if (!property || property.clientId !== service.clientId) {
    return { ...service, propertyId: undefined, propertyLabel: undefined };
  }
  return {
    ...service,
    propertyId: property.id,
    propertyLabel: property.label,
    address: property.address,
    locality: property.locality,
  };
}

export async function saveBeforeExit(flush: () => Promise<void>, onBack: () => void) {
  await flush();
  onBack();
}
