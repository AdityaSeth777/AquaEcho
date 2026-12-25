import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';

/** The server lists a watch under the hash of its token. */
export const sha256 = (text: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
