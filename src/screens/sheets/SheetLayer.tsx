import type { ComponentType } from 'react';
import { type SheetId, useGame } from '../../app/store';
import { useLinger } from '../../ui/hooks';
import { AnimalsSheet } from './AnimalsSheet';
import { AnvilSheet } from './AnvilSheet';
import { AwaySheet } from './AwaySheet';
import { BoardSheet } from './BoardSheet';
import { FeedbackSheet } from './FeedbackSheet';
import { FiresSheet } from './FireBook';
import { FolkSheet } from './FolkSheet';
import { GearChestSheet } from './GearChestSheet';
import { HelpersSheet } from './HelpersSheet';
import { DungeonSheet } from './DungeonSheet';
import { KeeperSheet } from './KeeperSheet';
import { KitchenSheet } from './KitchenSheet';
import { MapSheet } from './MapSheet';
import { MenuSheet } from './MenuSheet';
import { MineSheet } from './MineSheet';
import { QuestSheet } from './QuestSheet';
import { RestSheet } from './RestSheet';
import { SettingsSheet } from './Settings';
import { ShipSheet } from './ShipSheet';
import { StalkSheet } from './StalkSheet';
import { TalkSheet } from './TalkSheet';
import { TradeSheet } from './TradeSheet';

export interface SheetProps {
  leaving: boolean;
  onClose: () => void;
}
const sheets: Record<SheetId, ComponentType<SheetProps>> = {
  menu: MenuSheet,
  quests: QuestSheet,
  map: MapSheet,
  anvil: AnvilSheet,
  animals: AnimalsSheet,
  keeper: KeeperSheet,
  gearchest: GearChestSheet,
  kitchen: KitchenSheet,
  helpers: HelpersSheet,
  rest: RestSheet,
  talk: TalkSheet,
  folk: FolkSheet,
  board: BoardSheet,
  fires: FiresSheet,
  trade: TradeSheet,
  away: AwaySheet,
  dungeon: DungeonSheet,
  stalk: StalkSheet,
  feedback: FeedbackSheet,
  settings: SettingsSheet,
  ship: ShipSheet,
  mine: MineSheet,
};

/** As long as the way out in CSS. */
const LEAVE_MS = 260;

export function SheetLayer() {
  const sheet = useGame((s) => s.sheet);
  const openSheet = useGame((s) => s.openSheet);
  const { shown, leaving } = useLinger(sheet, LEAVE_MS);
  if (!shown) return null;
  const Content = sheets[shown];
  return <Content key={shown} leaving={leaving} onClose={() => openSheet(null)} />;
}
