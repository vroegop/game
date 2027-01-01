import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isCancel } from './share';

/**
 * Gives the player a file. A browser downloads it. The app opens the share menu, where the player picks their own
 * storage, mail or a chat.
 */
export async function giveFile(name: string, text: string): Promise<'given' | 'cancelled' | 'failed'> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { uri } = await Filesystem.writeFile({
        path: name,
        data: text,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({ title: name, files: [uri], dialogTitle: 'Keep your backup' });
      return 'given';
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'given';
  } catch (e) {
    return isCancel(e) ? 'cancelled' : 'failed';
  }
}

/** Nothing that the game writes is nearly this large. */
const LARGEST = 20_000_000;
/** Lets the player pick a file and reads it. Null when they picked none. */
export function takeFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    // Without `accept`: a file that came through a chat may have lost its type, and could not be picked.
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const [file] = input.files ?? [];
      if (!file) return resolve(null);
      if (file.size > LARGEST) return resolve('');
      file.text().then(resolve, reject);
    });
    input.click();
  });
}
