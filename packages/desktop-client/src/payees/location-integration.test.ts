import type { LocationCoordinates } from '@actual-app/core/shared/location-utils';
import type {
  NearbyPayeeEntity,
  PayeeLocationEntity,
} from '@actual-app/core/types/models';
import { beforeEach, describe, expect, it } from 'vitest';

import type {
  GeolocationAdapter,
  LocationApiClient,
} from './location-adapters';
import { LocationService } from './location-service';

// Clean test implementations - no complex mocking needed
class TestGeolocationAdapter implements GeolocationAdapter {
  private callCount = 0;

  constructor(
    private mockPosition: LocationCoordinates,
    private shouldThrow = false,
  ) {}

  async getCurrentPosition(): Promise<LocationCoordinates> {
    this.callCount++;
    if (this.shouldThrow) {
      throw new Error('Geolocation denied');
    }
    return { ...this.mockPosition }; // Return copy to avoid mutation
  }

  getCallCount(): number {
    return this.callCount;
  }
}

class FlakyGeolocationAdapter implements GeolocationAdapter {
  private callCount = 0;

  constructor(
    private failuresBeforeSuccess: number,
    private mockPosition: LocationCoordinates,
  ) {}

  async getCurrentPosition(): Promise<LocationCoordinates> {
    this.callCount++;
    if (this.callCount <= this.failuresBeforeSuccess) {
      throw new Error('Location unavailable');
    }
    return { ...this.mockPosition };
  }

  getCallCount(): number {
    return this.callCount;
  }
}

class DeferredGeolocationAdapter implements GeolocationAdapter {
  private callCount = 0;
  private readonly request: Promise<LocationCoordinates>;
  private resolveRequest!: (position: LocationCoordinates) => void;
  private rejectRequest!: (error: Error) => void;

  constructor() {
    this.request = new Promise<LocationCoordinates>((resolve, reject) => {
      this.resolveRequest = resolve;
      this.rejectRequest = reject;
    });
  }

  getCurrentPosition(): Promise<LocationCoordinates> {
    this.callCount++;
    return this.request;
  }

  resolve(position: LocationCoordinates): void {
    this.resolveRequest(position);
  }

  reject(error: Error): void {
    this.rejectRequest(error);
  }

  getCallCount(): number {
    return this.callCount;
  }
}

class TestApiClient implements LocationApiClient {
  public saveLocationCalls: Array<{
    payeeId: string;
    coordinates: LocationCoordinates;
  }> = [];
  public deleteLocationCalls: string[] = [];
  public getLocationsCalls: string[] = [];

  constructor(
    private mockLocations: PayeeLocationEntity[] = [],
    private mockNearbyPayees: NearbyPayeeEntity[] = [],
    private mockLocationId = 'test-location-id',
    private shouldThrowOnSave = false,
  ) {}

  async saveLocation(
    payeeId: string,
    coordinates: LocationCoordinates,
  ): Promise<string> {
    this.saveLocationCalls.push({ payeeId, coordinates });
    if (this.shouldThrowOnSave) {
      throw new Error('Save failed');
    }
    return this.mockLocationId;
  }

  async getLocations(payeeId: string): Promise<PayeeLocationEntity[]> {
    this.getLocationsCalls.push(payeeId);
    return this.mockLocations.filter(loc => loc.payee_id === payeeId);
  }

  async deleteLocation(locationId: string): Promise<void> {
    this.deleteLocationCalls.push(locationId);
  }

  async getNearbyPayees(): Promise<NearbyPayeeEntity[]> {
    return this.mockNearbyPayees;
  }
}

class FailingNearbyApiClient extends TestApiClient {
  async getNearbyPayees(): Promise<NearbyPayeeEntity[]> {
    throw new Error('Nearby lookup failed');
  }
}

describe('LocationService Integration Tests', () => {
  let testGeolocation: TestGeolocationAdapter;
  let testApiClient: TestApiClient;
  let locationService: LocationService;

  const defaultPosition = { latitude: 40.7128, longitude: -74.006 }; // NYC

  beforeEach(() => {
    testGeolocation = new TestGeolocationAdapter(defaultPosition);
    testApiClient = new TestApiClient();
    locationService = new LocationService(testGeolocation, testApiClient);
  });

  describe('Position Caching', () => {
    it('caches position to avoid repeated geolocation calls', async () => {
      const position1 = await locationService.getCurrentPosition();
      const position2 = await locationService.getCurrentPosition();

      expect(position1).toEqual(defaultPosition);
      expect(position2).toEqual(defaultPosition);
      expect(testGeolocation.getCallCount()).toBe(1); // Only called once due to caching
    });

    it('refreshes position after calling reset()', async () => {
      await locationService.getCurrentPosition();
      expect(testGeolocation.getCallCount()).toBe(1);

      locationService.reset();
      await locationService.getCurrentPosition();

      expect(testGeolocation.getCallCount()).toBe(2); // Called again after reset
    });

    it('shares one position request between concurrent callers', async () => {
      const [first, second] = await Promise.all([
        locationService.getCurrentPosition(),
        locationService.getCurrentPosition(),
      ]);

      expect(first).toEqual(defaultPosition);
      expect(second).toEqual(defaultPosition);
      expect(testGeolocation.getCallCount()).toBe(1);
    });

    it('shares one rejecting position request between concurrent callers', async () => {
      const deferredGeolocation = new DeferredGeolocationAdapter();
      const service = new LocationService(deferredGeolocation, testApiClient);

      const first = service.getCurrentPosition();
      const second = service.getCurrentPosition();
      expect(deferredGeolocation.getCallCount()).toBe(1);

      // Attach the settlement handlers before rejecting the shared request.
      const settled = Promise.allSettled([first, second]);
      deferredGeolocation.reject(new Error('Location timeout'));

      const results = await settled;
      expect(results).toEqual([
        { status: 'rejected', reason: new Error('Location timeout') },
        { status: 'rejected', reason: new Error('Location timeout') },
      ]);
      expect(deferredGeolocation.getCallCount()).toBe(1);
    });

    it('does not cache a position that arrives after reset()', async () => {
      const deferredGeolocation = new DeferredGeolocationAdapter();
      const service = new LocationService(deferredGeolocation, testApiClient);

      const first = service.getCurrentPosition();
      service.reset();
      deferredGeolocation.resolve(defaultPosition);

      await expect(first).resolves.toEqual(defaultPosition);

      // The reset cache must not be repopulated by the late result.
      await service.getCurrentPosition();
      expect(deferredGeolocation.getCallCount()).toBe(2);
    });
  });

  describe('Error Handling', () => {
    it('propagates geolocation errors with meaningful messages', async () => {
      const errorGeolocation = new TestGeolocationAdapter(
        defaultPosition,
        true,
      );
      const serviceWithError = new LocationService(
        errorGeolocation,
        testApiClient,
      );

      await expect(serviceWithError.getCurrentPosition()).rejects.toThrow(
        'Geolocation denied',
      );
    });

    it('propagates API save errors', async () => {
      const errorApiClient = new TestApiClient([], [], 'id', true);
      const serviceWithError = new LocationService(
        testGeolocation,
        errorApiClient,
      );

      await expect(
        serviceWithError.savePayeeLocation('payee-123', defaultPosition),
      ).rejects.toThrow('Save failed');
    });

    it('does not cache a failed position request', async () => {
      const flakyGeolocation = new FlakyGeolocationAdapter(1, defaultPosition);
      const service = new LocationService(flakyGeolocation, testApiClient);

      await expect(service.getCurrentPosition()).rejects.toThrow(
        'Location unavailable',
      );
      await expect(service.getCurrentPosition()).resolves.toEqual(
        defaultPosition,
      );

      expect(flakyGeolocation.getCallCount()).toBe(2);
    });

    it('propagates nearby payee lookup errors instead of an empty list', async () => {
      const service = new LocationService(
        testGeolocation,
        new FailingNearbyApiClient(),
      );

      await expect(service.getNearbyPayees(defaultPosition)).rejects.toThrow(
        'Nearby lookup failed',
      );
    });
  });

  describe('API Integration', () => {
    it('calls save location with correct parameters', async () => {
      const payeeId = 'payee-456';
      const coordinates = { latitude: 41.8781, longitude: -87.6298 }; // Chicago

      const result = await locationService.savePayeeLocation(
        payeeId,
        coordinates,
      );

      expect(result).toBe('test-location-id');
      expect(testApiClient.saveLocationCalls).toEqual([
        { payeeId, coordinates },
      ]);
    });

    it('retrieves payee locations correctly', async () => {
      const payeeId = 'payee-789';
      const mockLocations: PayeeLocationEntity[] = [
        {
          id: 'loc-1',
          payee_id: payeeId,
          latitude: 40.7128,
          longitude: -74.006,
          created_at: Date.now() - 1000,
        },
        {
          id: 'loc-2',
          payee_id: 'other-payee',
          latitude: 40.75,
          longitude: -74.0,
          created_at: Date.now(),
        },
      ];

      testApiClient = new TestApiClient(mockLocations);
      locationService = new LocationService(testGeolocation, testApiClient);

      const result = await locationService.getPayeeLocations(payeeId);

      expect(result).toHaveLength(1);
      expect(result[0].payee_id).toBe(payeeId);
      expect(testApiClient.getLocationsCalls).toEqual([payeeId]);
    });

    it('deletes location correctly', async () => {
      const locationId = 'location-to-delete';

      await locationService.deletePayeeLocation(locationId);

      expect(testApiClient.deleteLocationCalls).toEqual([locationId]);
    });
  });

  describe('Edge Cases', () => {
    it('handles zero coordinates', async () => {
      testGeolocation = new TestGeolocationAdapter({
        latitude: 0,
        longitude: 0,
      });
      locationService = new LocationService(testGeolocation, testApiClient);

      const position = await locationService.getCurrentPosition();
      expect(position).toEqual({ latitude: 0, longitude: 0 });
    });
  });
});
