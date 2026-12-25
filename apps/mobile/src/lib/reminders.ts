import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

/** 1 is Sunday, as the notification system counts. */
export type Reminders = { days: number[]; time: string };
const KEY = 'reminders';
const CHANNEL = 'reminders';

export const loadReminders = async (): Promise<Reminders> =>
  JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{"days":[],"time":"18:00"}') as Reminders;

/** Reminders live on this phone only. Nothing is sent to a server. */
export async function saveReminders({ days, time }: Reminders) {
  const clock = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  if (!clock) throw new Error('Enter the reminder time as hours and minutes, such as 18:00.');
  if (days.length) {
    // Android needs the channel before it will ask for permission.
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Swim reminders', importance: Notifications.AndroidImportance.DEFAULT });
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) throw new Error('Notifications are off for AquaEcho. Turn them on in your phone’s settings, then save again.');
  }
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const weekday of days) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Time to swim', body: 'You planned a swim today.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour: Number(clock[1]), minute: Number(clock[2]), channelId: CHANNEL },
    });
  }
  await AsyncStorage.setItem(KEY, JSON.stringify({ days, time: time.trim() }));
}
