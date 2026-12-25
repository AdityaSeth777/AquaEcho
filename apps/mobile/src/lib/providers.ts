import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Apple from 'expo-apple-authentication';
import { randomUUID } from 'expo-crypto';
import { GoogleAuthProvider, OAuthProvider, type AuthCredential } from 'firebase/auth';
import { Platform } from 'react-native';
import { sha256 } from './hash';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
/** Hidden until the client IDs are set, rather than shown and failing. */
export const googleReady = Boolean(webClientId && (Platform.OS !== 'ios' || iosClientId));
export const appleReady = () => Platform.OS === 'ios' ? Apple.isAvailableAsync() : Promise.resolve(false);

/** null when the person closes the Google window. */
export async function askGoogle(): Promise<AuthCredential | null> {
  GoogleSignin.configure({ webClientId, iosClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (result.type === 'cancelled') return null;
  if (!result.data.idToken) throw new Error('Google did not confirm your account. Try again.');
  return GoogleAuthProvider.credential(result.data.idToken);
}
/** Otherwise the next person on this phone would be signed in to the same Google account without being asked. */
export async function leaveGoogle() {
  if (googleReady) await GoogleSignin.signOut();
}

/** null when the person closes the Apple window. */
export async function askApple(): Promise<AuthCredential | null> {
  // Apple signs the hash and Firebase checks it against the original, so a stolen answer cannot be reused.
  const rawNonce = randomUUID() + randomUUID();
  try {
    const { identityToken } = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.EMAIL], nonce: await sha256(rawNonce),
    });
    if (!identityToken) throw new Error('Apple did not confirm your account. Try again.');
    return new OAuthProvider('apple.com').credential({ idToken: identityToken, rawNonce });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}
