import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { AtkinsonHyperlegibleNext_800ExtraBold } from '@expo-google-fonts/atkinson-hyperlegible-next/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { AccountProvider, outboxFor, useAccount } from '@/lib/data';
import { HealthSync } from '@/lib/phone';
import { ErrorText, Notice, Screen, Text, Title, fonts, useColors } from '@/lib/ui';
import { Setup, SignIn } from '@/lib/welcome';

void SplashScreen.preventAutoHideAsync();
const RETRY_MS = 60_000;

export default function Root() {
  const [loaded, failed] = useFonts({ AtkinsonHyperlegibleNext_400Regular, AtkinsonHyperlegibleNext_700Bold, AtkinsonHyperlegibleNext_800ExtraBold });
  const ready = loaded || failed !== null;
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;
  return <AccountProvider><StatusBar style="auto" /><Gate /></AccountProvider>;
}

function Gate() {
  const account = useAccount();
  const c = useColors();
  // Children's swims wait in queues of their own, and upload whoever is on screen.
  const uids = account.state === 'ready' ? [account.me, ...account.children].map((p) => p.uid).join() : '';
  useEffect(() => {
    if (!uids) return;
    const flush = () => uids.split(',').forEach((uid) => void outboxFor(uid).flush());
    flush();
    const timer = setInterval(flush, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') flush(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [uids]);

  switch (account.state) {
    case 'loading': return <Screen><Notice>Loading</Notice></Screen>;
    case 'error': return <Screen><ErrorText>Your account could not be loaded. Check your connection, then reopen the app.</ErrorText></Screen>;
    case 'unconfigured': return <Screen><Title>AquaEcho</Title><Text>This build has no server settings yet, so accounts are not available.</Text></Screen>;
    case 'signed-out': return <SignIn />;
    case 'needs-setup': return <Setup />;
    case 'ready': return <><HealthSync />
      <Stack screenOptions={{ headerStyle: { backgroundColor: c.ground }, headerTintColor: c.text, headerTitleStyle: { fontFamily: fonts.bold }, headerShadowVisible: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
        <Stack.Screen name="add" options={{ title: 'Add a swim' }} />
        <Stack.Screen name="guide" />
        <Stack.Screen name="child" options={{ title: 'Add a child' }} />
        <Stack.Screen name="swim/[id]" options={{ title: 'Swim' }} />
        <Stack.Screen name="swimmer/[id]" options={{ title: 'Swimmer' }} />
      </Stack></>;
  }
}
