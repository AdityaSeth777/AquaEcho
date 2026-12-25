import { Tabs } from 'expo-router';
import { fonts, useColors } from '@/lib/ui';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: c.onSignal, tabBarActiveBackgroundColor: c.signal, tabBarInactiveTintColor: c.text,
      tabBarStyle: { backgroundColor: c.ground, borderTopWidth: 3, borderTopColor: c.text, height: 84 },
      tabBarItemStyle: { paddingHorizontal: 0 }, tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 16, marginStart: 0, marginLeft: 0, marginHorizontal: 0 }, tabBarLabelPosition: 'beside-icon',
      tabBarIconStyle: { display: 'none' }, tabBarIcon: () => null,
    }}>
      <Tabs.Screen name="index" options={{ title: 'Week' }} />
      <Tabs.Screen name="swims" options={{ title: 'Swims' }} />
      <Tabs.Screen name="goals" options={{ title: 'Goals' }} />
      <Tabs.Screen name="coaching" options={{ title: 'Coach' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
