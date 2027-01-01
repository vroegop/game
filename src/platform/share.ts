import { Share } from '@capacitor/share';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Closing the share menu is no error, but browsers and Android both report it as one. */
export const isCancel = (e: unknown) =>
  e instanceof Error && (e.name === 'AbortError' || /cancell?ed/i.test(e.message));

/** Opens the share menu of the device. A browser without one gets the text on the clipboard. */
export async function shareText(title: string, text: string): Promise<ShareResult> {
  try {
    if ((await Share.canShare()).value) {
      await Share.share({ title, text, dialogTitle: title });
      return 'shared';
    }
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
