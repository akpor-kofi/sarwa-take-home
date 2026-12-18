import Constants from 'expo-constants';
import { Platform } from 'react-native';

const railway = 'https://api-production-c4bf1c74.up.railway.app';
const override = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

function localHost() {
  if (Platform.OS === 'web') return globalThis.location?.hostname || 'localhost';
  return (
    Constants.expoConfig?.hostUri?.split(':')[0] ||
    (Platform.OS === 'android' ? '10.0.2.2' : 'localhost')
  );
}

export const apiURL = override === 'local' ? `http://${localHost()}:8080` : override || railway;

// Preserve the original local cache. Never forward its token or pending saves to Railway.
// SecureStore keys and SQLite filenames both need a filesystem-safe suffix.
export const storageSuffix =
  override === 'local' ? '' : '.' + encodeURIComponent(apiURL).replaceAll('%', '_');
