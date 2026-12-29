import { type ComponentType, useState } from 'react';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { Backpack } from './Backpack';
import { Settings } from './Settings';
import type { SheetProps } from './SheetLayer';
import { Skills } from './Skills';

const tabs = {
  bag: { name: 'Backpack', Page: Backpack },
  skills: { name: 'Skills', Page: Skills },
  settings: { name: 'Settings', Page: Settings },
} satisfies Record<string, { name: string; Page: ComponentType }>;
type TabId = keyof typeof tabs;

export function MenuSheet({ leaving, onClose }: SheetProps) {
  const [tab, setTab] = useState<TabId>('bag');
  const { name, Page } = tabs[tab];
  return (
    <Sheet title={name} leaving={leaving} onClose={onClose}>
      <div className="tabs" role="tablist">
        {(Object.keys(tabs) as TabId[]).map((id) => (
          <Button key={id} look="plain" role="tab" aria-selected={id === tab} onClick={() => setTab(id)}>
            {tabs[id].name}
          </Button>
        ))}
      </div>
      <div role="tabpanel" aria-label={name}>
        <Page />
      </div>
    </Sheet>
  );
}
