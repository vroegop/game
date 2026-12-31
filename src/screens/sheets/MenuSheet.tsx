import { type ComponentType, useState } from 'react';
import { useLive } from '../../app/live';
import type { Player } from '../../core/player';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { Backpack } from './Backpack';
import { CropBook } from './CropBook';
import { FishBook } from './FishBook';
import { Gear } from './Gear';
import { Settings } from './Settings';
import type { SheetProps } from './SheetLayer';
import { Skills } from './Skills';

const tabs = {
  bag: { name: 'Backpack', Page: Backpack },
  gear: { name: 'Gear', Page: Gear },
  skills: { name: 'Skills', Page: Skills },
  fish: { name: 'Fish book', Page: FishBook },
  crops: { name: 'Crop book', Page: CropBook },
  settings: { name: 'Settings', Page: Settings },
} satisfies Record<string, { name: string; Page: ComponentType }>;
type TabId = keyof typeof tabs;
/** On the tab itself there is little room. */
const SHORT: Partial<Record<TabId, string>> = { fish: 'Fish', crops: 'Crops' };

/** A book opens once the player has begun with what it is about. */
const BEGUN: Partial<Record<TabId, (player: Player) => boolean>> = {
  gear: ({ quests }) => quests.did('forge'),
  fish: ({ rod, fish }) => rod > 0 || Object.keys(fish).length > 0,
  crops: ({ gear, crops }) => gear.hoe > 0 || Object.keys(crops).length > 0,
};

export function MenuSheet({ leaving, onClose }: SheetProps) {
  const [tab, setTab] = useState<TabId>('bag');
  const player = useLive((g) => g.player);
  const shown = (Object.keys(tabs) as TabId[]).filter((id) => BEGUN[id]?.(player) ?? true);
  const { name, Page } = tabs[tab];
  return (
    <Sheet title={name} leaving={leaving} onClose={onClose}>
      <div className="tabs" role="tablist">
        {shown.map((id) => (
          <Button key={id} look="plain" role="tab" aria-selected={id === tab} onClick={() => setTab(id)}>
            {SHORT[id] ?? tabs[id].name}
          </Button>
        ))}
      </div>
      <div role="tabpanel" aria-label={name}>
        <Page />
      </div>
    </Sheet>
  );
}
