import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import type { PictureId } from '../../assets/pictures';
import type { QuickMenu } from '../../core/home/home';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';

const LOOKS: Record<QuickMenu['id'], [string, PictureId]> = {
  campfire: ['campfire', 'campfire'],
  chest: ['chest', 'chest'],
  furnace: ['furnace', 'furnace'],
  mill: ['mill', 'flour'],
  loom: ['loom', 'loom'],
  field: ['field', 'field'],
  cow: ['cow', 'cow'],
  barn: ['animals', 'hen'],
  helper: ['the errands', 'basket'],
};

/** A menu that was put away becomes a small button, for whoever wants it back without walking off first. */
export function Reopen() {
  const { home } = useGame((s) => s.game);
  const { fishing } = home;
  const menu = useLive(() => home.shutMenu);
  const hasBait = useLive(() => fishing.baitShut && !!home.offer?.fishes && fishing.baits.length > 0);
  if (!menu && !hasBait) return null;
  const [name, picture] = menu ? LOOKS[menu.id] : (['bait', 'worm'] as const);
  return (
    <Button
      key={name}
      look="plum"
      cue="open"
      className="reopen"
      aria-label={`Open ${name}`}
      onClick={() => (menu ? home.reopenMenu() : fishing.shutBait(false))}
    >
      <Picture id={picture} />
    </Button>
  );
}
