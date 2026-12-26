import { DEFAULT_MAX_DISTANCE_METERS } from '@actual-app/core/shared/constants';
import type { LocationCoordinates } from '@actual-app/core/shared/location-utils';
import type {
  NearbyPayeeEntity,
  PayeeLocationEntity,
} from '@actual-app/core/types/models';

import type {
  GeolocationAdapter,
  LocationApiClient,
} from './location-adapters';

export class LocationService {
  private currentPosition: LocationCoordinates | null = null;
  private lastLocationTime: number = 0;
  private pendingPosition: Promise<LocationCoordinates> | null = null;
  private generation = 0;
  private readonly CACHE_DURATION = 60000; // 1 minute cache

  constructor(
    private geolocation: GeolocationAdapter,
    private apiClient: LocationApiClient,
  ) {}

  async getCurrentPosition(): Promise<LocationCoordinates> {
    // Return cached position if it's recent
    if (
      this.currentPosition &&
      Date.now() - this.lastLocationTime < this.CACHE_DURATION
    ) {
      return this.currentPosition;
    }

    // The native geolocation plugin keeps a single request running and a
    // timeout rejects every pending callback. Callers (nearby payees, the
    // save-location chip) therefore share one request instead of each
    // starting their own and losing the position together.
    if (this.pendingPosition) {
      return this.pendingPosition;
    }

    // A caller that joins the request after reset() still receives its
    // result, but the cache write is skipped so the reset is not undone.
    const generation = this.generation;
    this.pendingPosition = this.geolocation
      .getCurrentPosition()
      .then(position => {
        if (generation === this.generation) {
          this.currentPosition = position;
          this.lastLocationTime = Date.now();
        }
        return position;
      })
      .catch(error => {
        console.warn('Geolocation error:', error);
        throw error;
      })
      .finally(() => {
        this.pendingPosition = null;
      });

    return this.pendingPosition;
  }

  async savePayeeLocation(
    payeeId: string,
    coordinates: LocationCoordinates,
  ): Promise<string> {
    try {
      return await this.apiClient.saveLocation(payeeId, coordinates);
    } catch (error) {
      console.error('Failed to save payee location:', error);
      throw error;
    }
  }

  async getPayeeLocations(payeeId: string): Promise<PayeeLocationEntity[]> {
    try {
      return await this.apiClient.getLocations(payeeId);
    } catch (error) {
      console.error('Failed to get payee locations:', error);
      throw error;
    }
  }

  async deletePayeeLocation(locationId: string): Promise<void> {
    try {
      await this.apiClient.deleteLocation(locationId);
    } catch (error) {
      console.error('Failed to delete payee location:', error);
      throw error;
    }
  }

  async getNearbyPayees(
    coordinates: LocationCoordinates,
    maxDistance: number = DEFAULT_MAX_DISTANCE_METERS,
  ): Promise<NearbyPayeeEntity[]> {
    try {
      return await this.apiClient.getNearbyPayees(coordinates, maxDistance);
    } catch (error) {
      console.error('Failed to get nearby payees:', error);
      // A failed lookup must not look like "no payees nearby": the empty
      // answer would be cached for the rest of the session.
      throw error;
    }
  }

  /**
   * Reset the cached location data
   * Useful for testing or when you want to force a fresh location request
   */
  reset(): void {
    this.generation++;
    this.currentPosition = null;
    this.lastLocationTime = 0;
  }
}
