import { type ComponentType, useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import { type MenuTab, useGame } from '../../app/store';
import type { Player } from '../../core/player';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { Backpack } from './Backpack';
import { Book } from './Book';
import { Gear } from './Gear';
import { Settings } from './Settings';
import type { SheetProps } from './SheetLayer';
import { Skills } from './Skills';

interface Tab {
  name: string;
  /** On the tab itself there is little room. */
  short?: string;
  Page: ComponentType;
  /** It opens once the player has begun with what it is about. */
  begun?: (player: Player) => boolean;
  /** Something waits there to be picked up. */
  waits?: (player: Player) => boolean;
}
const tabs: Record<MenuTab, Tab> = {
  bag: { name: 'Backpack', short: 'Pack', Page: Backpack },
  gear: { name: 'Gear', Page: Gear, begun: ({ quests }) => quests.did('forge') },
  skills: {
    name: 'Skills',
    Page: Skills,
    waits: ({ book }) => book.waiting.some((id) => !isOfBook(id)),
  },
  book: {
    name: 'Collection book',
    short: 'Book',
    Page: Book,
    begun: ({ quests, rod, gear, fish, crops }) =>
      quests.did('forge') || rod > 0 || gear.hoe > 0 || Object.keys({ ...fish, ...crops }).length > 0,
    waits: ({ book }) => book.waiting.some(isOfBook),
  },
  settings: { name: 'Settings', Page: Settings },
};
const isOfBook = (prize: string) => prize.startsWith('page:') || prize.startsWith('book:');

export function MenuSheet({ leaving, onClose }: SheetProps) {
  const { tab, page, skill } = useGame((s) => s.menu);
  const showMenu = useGame((s) => s.showMenu);
  const player = useLive((g) => g.player);
  const shown = (Object.keys(tabs) as MenuTab[]).filter((id) => tabs[id].begun?.(player) ?? true);
  const { name, Page } = tabs[tab];
  const panel = useRef<HTMLDivElement>(null);
  // Another page begins at its top.
  useEffect(() => {
    const body = panel.current?.closest('.sheet__body');
    if (body) body.scrollTop = 0;
  }, [tab, page, skill]);
  const { gems, coins } = player.stock;
  const purse = tab !== 'settings' && (
    <span
      className="purse"
      role="img"
      aria-label={`You have ${gems} gems${coins ? ` and ${coins} coins` : ''}`}
    >
      <Picture id="gem" />
      {gems.toLocaleString('en')}
      {coins > 0 && (
        <>
          <Picture id="coin" />
          {coins.toLocaleString('en')}
        </>
      )}
    </span>
  );
  return (
    <Sheet title={name} leaving={leaving} onClose={onClose} aside={purse} tall>
      <div className="tabs" role="tablist">
        {shown.map((id) => (
          <Button
            key={id}
            look="plain"
            role="tab"
            aria-selected={id === tab}
            onClick={() => showMenu({ tab: id })}
          >
            {tabs[id].short ?? tabs[id].name}
            {tabs[id].waits?.(player) && <i className="dot" />}
          </Button>
        ))}
      </div>
      <div ref={panel} className="menu-page" role="tabpanel" aria-label={name}>
        <Page />
      </div>
    </Sheet>
  );
}
