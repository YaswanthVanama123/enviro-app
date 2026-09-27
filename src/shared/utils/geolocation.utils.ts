import {PermissionsAndroid, Platform} from 'react-native';
import type {CapturedLocation, SignatureLocation} from '../../services/api/endpoints/signature.api';

export type GeolocationOutcome =
  | {status: 'captured'; location: CapturedLocation}
  | {status: 'denied'}
  | {status: 'unavailable'}
  | {status: 'timeout'};

let GeolocationModule: any = null;
try {
  GeolocationModule = require('@react-native-community/geolocation').default;
} catch {
  GeolocationModule = null;
}

async function ensureAndroidPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

export async function captureLocation(timeoutMs = 12000): Promise<GeolocationOutcome> {
  if (!GeolocationModule) {
    return {status: 'unavailable'};
  }

  const allowed = await ensureAndroidPermission();
  if (!allowed) {
    return {status: 'denied'};
  }

  return new Promise(resolve => {
    GeolocationModule.getCurrentPosition(
      (position: any) => {
        resolve({
          status: 'captured',
          location: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy,
          },
        });
      },
      (error: any) => {
        if (error?.code === 1) {
          resolve({status: 'denied'});
          return;
        }
        if (error?.code === 3) {
          resolve({status: 'timeout'});
          return;
        }
        resolve({status: 'unavailable'});
      },
      {enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0},
    );
  });
}

export function formatLocationSummary(location: SignatureLocation | null): string {
  if (!location) {
    return '';
  }
  if (location.address) {
    return location.address;
  }
  const parts = [location.city, location.region].filter(Boolean);
  if (parts.length > 0) {
    return parts.join(', ');
  }
  if (location.latitude !== null && location.longitude !== null) {
    return `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
  }
  return '';
}
