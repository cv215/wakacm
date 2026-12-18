import { LatLon } from './models';

export type LocationErrorCode = 'GPS_DENIED' | 'GPS_UNAVAILABLE' | 'GPS_TIMEOUT';

export class LocationError extends Error {
  constructor(readonly code: LocationErrorCode) {
    super(code);
  }
}

export const locationErrorCode = (error: GeolocationPositionError): LocationErrorCode =>
  error.code === error.PERMISSION_DENIED ? 'GPS_DENIED' : error.code === error.TIMEOUT ? 'GPS_TIMEOUT' : 'GPS_UNAVAILABLE';

export function currentPosition(precise = true): Promise<LatLon & { accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new LocationError('GPS_UNAVAILABLE'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy }),
      (error) => reject(new LocationError(locationErrorCode(error))),
      { enableHighAccuracy: precise, timeout: 15_000, maximumAge: precise ? 10_000 : 300_000 },
    );
  });
}
