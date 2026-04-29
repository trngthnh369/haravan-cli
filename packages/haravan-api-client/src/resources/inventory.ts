import type { HaravanClient, HaravanResponse } from '../client.js';
import type { Location, LocationsListResponse } from '../types/inventory.js';

export async function listLocations(
  client: HaravanClient,
): Promise<HaravanResponse<Location[]>> {
  const res = await client.get<LocationsListResponse>('/com/locations.json');
  return { data: res.data.locations ?? [], status: res.status, rateLimit: res.rateLimit };
}

export async function getLocation(
  client: HaravanClient,
  locationId: number,
): Promise<HaravanResponse<Location>> {
  const res = await client.get<{ location: Location }>(`/com/locations/${locationId}.json`);
  return { data: res.data.location, status: res.status, rateLimit: res.rateLimit };
}
