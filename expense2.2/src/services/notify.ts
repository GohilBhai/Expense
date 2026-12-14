import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function requestPermission() {
  await Notifications.setNotificationChannelAsync('default', { name: 'Reminders and budgets', importance: Notifications.AndroidImportance.DEFAULT });
  const current = await Notifications.getPermissionsAsync();
  return current.granted || (await Notifications.requestPermissionsAsync()).granted;
}

export const notifyNow = (title: string, body: string) =>
  Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });

/** Replaces all scheduled reminders with the given future ones. */
export async function scheduleReminders(items: { title: string; body: string; at: Date }[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const i of items.filter((x) => x.at.getTime() > Date.now()).slice(0, 50))
    await Notifications.scheduleNotificationAsync({
      content: { title: i.title, body: i.body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: i.at, channelId: 'default' },
    });
}
