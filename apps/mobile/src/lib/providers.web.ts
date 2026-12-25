import type { AuthCredential, User } from 'firebase/auth';

/** The website has its own Apple and Google sign-in. This web build of the phone app is only for testing. */
export const googleReady = false;
export const appleReady = async () => false;
export const askGoogle = async (): Promise<AuthCredential | null> => null;
export const askApple = async (): Promise<AuthCredential | null> => null;
export const leaveGoogle = async () => undefined;
export const confirmApple = async (_: User): Promise<{ code?: string } | null> => ({});
