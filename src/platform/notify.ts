import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/** A browser shows nothing once the page is closed, so only the app can do this. */
export const canNotify = Capacitor.isNativePlatform();
/** There is only ever one, and a new one takes its place. */
const ID = 1;
const CHANNEL = 'ready';

/** Asks the player, when the phone wants that. */
export async function allowNotices(): Promise<boolean> {
  const { display } = await LocalNotifications.requestPermissions();
  return display === 'granted';
}
/** Whether the player still allows it, without a question. */
export async function mayNotify(): Promise<boolean> {
  const { display } = await LocalNotifications.checkPermissions();
  return display === 'granted';
}
/** Shows a message later, also when the game is closed. */
export async function noticeAt(at: number, title: string, body: string): Promise<void> {
  await LocalNotifications.createChannel({ id: CHANNEL, name: 'Something is ready', importance: 3 });
  await LocalNotifications.schedule({
    notifications: [
      {
        id: ID,
        title,
        body,
        channelId: CHANNEL,
        // A few minutes later is fine, and an exact alarm takes another permission.
        isExactNotification: false,
        schedule: { at: new Date(at), allowWhileIdle: true },
      },
    ],
  });
}
/** Takes back a message that did not come yet, and one that still hangs there. */
export async function clearNotices(): Promise<void> {
  await LocalNotifications.cancel({ notifications: [{ id: ID }] });
  await LocalNotifications.removeAllDeliveredNotifications();
}
