import { useState } from 'react';
import { changesWith } from '../../app/gear';
import { useGame } from '../../app/store';
import { useLive } from '../../app/live';
import { percent } from '../../app/feedback';
import { itemPicture } from '../../app/names';
import {
  ARMOUR_SLOTS,
  ARROWS,
  FEATHERED,
  ARROW_WOOD,
  arrowCost,
  entries,
  METAL_SLOWS,
  NEEDLE,
  SUIT_IDS,
  suitInfo,
  GEODE_IDS,
  MINERAL_IDS,
  type QuestId,
  BAR_IDS,
  GOODS,
  itemInfo,
  itemOf,
  JEWEL_IDS,
  METALS,
  NAIL_BAR_IDS,
  NAILS,
  RUNES,
  RUNE_IDS,
  SET_POWER,
  SKILLS,
  TIER,
  TIERS,
  WARE_IDS,
  wareInfo,
  type GoodId,
  type ItemId,
  type NailBarId,
  type Make,
  type WareId,
  type Needs,
  type Tier,
} from '../../core/data';
import type { Game } from '../../core/game';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { Icon } from '../../ui/Icon';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { AnvilUpgrade } from './AnvilUpgrade';
import { Deltas } from './ItemFoot';
import { OrderBook } from './OrderBook';
import type { SheetProps } from './SheetLayer';
import { StoneSetter } from './StoneSetter';

const PAGES = {
  tools: 'Tools',
  armour: 'Armour',
  archery: 'Archery',
  magic: 'Magic',
  jewels: 'Jewelry',
  orders: 'Orders',
} as const;
type PageId = keyof typeof PAGES;

/** Pages with a weapon, what it uses up, and the clothes for it. */
const CRAFTS = {
  archery: { weapon: 'bow', make: 'leather', quests: ['bow', 'arrows', 'feathers', 'leather'] },
  magic: { weapon: 'staff', make: 'cloth', quests: ['staff', 'runes', 'robe'] },
} as const satisfies Partial<Record<PageId, { weapon: WareId; make: Make; quests: readonly QuestId[] }>>;
type CraftPage = keyof typeof CRAFTS;
const CRAFT_PAGES = Object.keys(CRAFTS) as CraftPage[];
const isCraft = (page: PageId): page is CraftPage => page in CRAFTS;

export function AnvilSheet({ leaving, onClose }: SheetProps) {
  const game = useGame((s) => s.game);
  const { player } = game;
  const noBars = useLive(({ player: { stock } }) => BAR_IDS.every((bar) => !stock.count(bar)));
  // The first tools go before everything else.
  const isNew = useLive(() => player.quests.learning);
  const knowsGold = useLive(() => player.stock.count('goldbar') > 0 || player.quests.did('gold'));
  // Below the tools, unless it is what the player came for.
  const isUpgrading = useLive(() => game.home.guide.next().step?.do === 'improve');
  const [page, setPage] = useState<PageId>(
    () =>
      (isForOrders(game) ? 'orders' : undefined) ??
      (jewelSteps(game) ? 'jewels' : undefined) ??
      CRAFT_PAGES.find((id) => (CRAFTS[id].quests as readonly QuestId[]).includes(player.quests.pinned)) ??
      'tools',
  );
  const hasMine = useLive(() => game.home.mine.isOpen);
  const hasBook = useLive(() => game.home.orders.isOpen);
  const isThere = { jewels: knowsGold || hasMine, orders: hasBook } as Partial<Record<PageId, boolean>>;
  const pages = (Object.keys(PAGES) as PageId[]).filter((id) => isThere[id] ?? true);
  return (
    <Sheet title="Anvil" leaving={leaving} onClose={onClose}>
      {!isNew && (
        <div className="tabs" role="tablist">
          {pages.map((id) => (
            <Button key={id} look="plain" role="tab" aria-selected={id === page} onClick={() => setPage(id)}>
              {PAGES[id]}
            </Button>
          ))}
        </div>
      )}
      {isUpgrading && page === 'tools' && <AnvilUpgrade />}
      {page === 'tools' && <Geodes />}
      {page === 'archery' && <Arrows />}
      {page === 'magic' && <Runes />}
      {isCraft(page) && <Needle />}
      {page === 'orders' ? (
        <OrderBook />
      ) : page === 'jewels' ? (
        <>
          {hasMine && <StoneSetter />}
          <div className="forge">
            {JEWEL_IDS.filter((id) => knowsGold || !itemInfo(id).perk).map((id) => (
              <Ware key={id} id={id} />
            ))}
          </div>
        </>
      ) : (
        <Metals key={page} page={page} isNew={isNew} />
      )}
      {!isNew && page === 'tools' && (
        <>
          <Nails />
          {!isUpgrading && <AnvilUpgrade />}
        </>
      )}
      {noBars && <p className="note note--center">Melt ore in a furnace to get bars.</p>}
    </Sheet>
  );
}

const isForOrders = ({ player, home }: Game) =>
  home.orders.isOpen && (['order', 'pleased'] as string[]).includes(player.quests.pinned);
/** Whether the player comes for a stone, or for something to set it in. */
const jewelSteps = ({ player, home }: Game) =>
  player.quests.pinned === 'setstone' &&
  home.mine.isOpen &&
  (home.mine.knownStones.length > 0 || !player.items.jewels.length);

const barOf = (tier: Tier) => Object.keys(itemInfo(`plate${tier}` as ItemId).forge!.cost)[0] as GoodId;

/** What a page shows of one metal. What begins a new skill comes first, because nobody looks for it here. */
function waresOf({ player }: Game, page: PageId, tier: Tier): ItemId[] {
  if (page === 'armour') return ARMOUR_SLOTS.map((slot) => itemOf(slot, tier)!.id);
  if (isCraft(page)) {
    const { weapon, make } = CRAFTS[page];
    const suit = SUIT_IDS.map(suitInfo).find((one) => one.make === make && one.tier === tier);
    return [itemOf(weapon, tier)!.id, ...(suit?.items ?? [])];
  }
  const { items } = player;
  const starts = (id: ItemId) => isStart(items.tierOf(itemInfo(id).slot), id);
  const all = WARE_IDS.filter(
    (id) => id !== 'bow' && id !== 'staff' && (id !== 'rod' || player.rod > 0),
  ).flatMap((id) => itemOf(id, tier)?.id ?? []);
  return [...all.filter(starts), ...all.filter((id) => !starts(id))];
}
const isStart = (worn: Tier, id: ItemId) => {
  const { slot } = itemInfo(id);
  return !worn && slot in wareStarts;
};
const wareStarts = Object.fromEntries(
  WARE_IDS.flatMap((id) => {
    const { starts } = wareInfo(id);
    return starts ? [[id, starts]] : [];
  }),
) as Partial<Record<string, keyof typeof SKILLS>>;

/** The metals that the player can work, and the next one as a goal. */
function metalsFor(game: Game, page: PageId): Tier[] {
  // Tools and armour show the same metals. What archers and wizards use asks for another skill.
  const pages: PageId[] = isCraft(page) ? [page] : ['tools', 'armour'];
  const isOpen = (tier: Tier) =>
    pages.some((one) => waresOf(game, one, tier).some((id) => game.home.smithy.craftOf(id)?.isOpen));
  const best = Math.max(TIER.copper, ...METALS.filter(isOpen));
  return METALS.filter((tier) => tier <= best + 1);
}
/** Opens at the best metal with something new that can be made now, or else at the first with something new. */
function firstMetal(game: Game, page: PageId): Tier {
  const { home, player } = game;
  const isNew = (id: ItemId) => !player.items.hasLike(id);
  const open = metalsFor(game, page).filter((tier) =>
    waresOf(game, page, tier).some((id) => isNew(id) && home.smithy.craftOf(id)?.isOpen),
  );
  const ready = open.filter((tier) =>
    waresOf(game, page, tier).some((id) => isNew(id) && player.stock.has(itemInfo(id).forge!.cost)),
  );
  return ready.at(-1) ?? open[0] ?? metalsFor(game, page).at(-1)!;
}

function Metals({ page, isNew }: { page: PageId; isNew: boolean }) {
  const game = useGame((s) => s.game);
  const metals = useLive(() => metalsFor(game, page));
  const [tier, setTier] = useState<Tier>(() => firstMetal(game, page));
  const wares = useLive(() => waresOf(game, page, tier));
  const items = useLive(() => game.player.items);
  const owned = wares.filter((id) => items.count(id)).length;
  return (
    <>
      {!isNew && (
        <div className="metals" role="radiogroup" aria-label="Metal">
          {metals.map((one) => (
            <Button
              key={one}
              look="plain"
              role="radio"
              aria-checked={one === tier}
              aria-label={TIERS[one]}
              onClick={() => setTier(one)}
            >
              <Picture id={barOf(one)} />
            </Button>
          ))}
        </div>
      )}
      {!isNew && (
        <h3 className="load forge__title">
          {isCraft(page) ? craftTitle(page, tier) : `${TIERS[tier]} ${page === 'armour' ? 'suit' : 'tools'}`}
          <small>{page !== 'tools' && `You have ${owned} of ${wares.length}`}</small>
        </h3>
      )}
      <div className="forge">
        {wares.map((id) => (
          <Ware key={id} id={id} />
        ))}
        {isCraft(page) && wares.length > 1 && (
          <p className="ware ware--note ware--wide">
            <small>
              All five of one kind: {page === 'magic' ? 'spells' : 'arrows'} hit {percent(SET_POWER)} harder.
              Every piece of metal armour makes {page === 'magic' ? 'casting' : 'shooting'}{' '}
              {percent(METAL_SLOWS)} slower.
            </small>
          </p>
        )}
        {page === 'armour' && (
          <div className="ware ware--note">
            <Picture id="armorstand" />
            <small>
              All five of one metal: hits {Math.round(SET_POWER * 100)}% harder. A gear chest can show them on
              a stand.
            </small>
          </div>
        )}
      </div>
    </>
  );
}

function craftTitle(page: CraftPage, tier: Tier): string {
  if (page === 'magic') {
    if (tier === TIER.iron) return 'Iron and cloth';
    return `${TIERS[tier]} ${tier < TIER.iron ? 'staff' : 'trim'}`;
  }
  if (tier === TIER.copper) return 'Bow and leather';
  return `${TIERS[tier]} ${tier === TIER.bronze ? 'bow' : 'studs'}`;
}
const takes = ({ skill, level }: Needs) => `takes ${SKILLS[skill].name.toLowerCase()} level ${level}`;

/** Round stones from deposits. The hero opens them one after the other, and nobody knows what is in them. */
function Geodes() {
  const { home, player } = useGame((s) => s.game);
  const mine = useLive(() => GEODE_IDS.filter((id) => player.stock.count(id)));
  const known = useLive(() => MINERAL_IDS.filter((id) => player.finds.minerals[id]).length);
  return (
    <>
      {mine.map((id) => (
        <div key={id} className="nails nails--geode">
          <Picture id={id} />
          <p>
            <b>{GOODS[id].name}</b>
            <small>You have {player.stock.count(id)}</small>
            <small>
              {known} of {MINERAL_IDS.length} crystals found
            </small>
          </p>
          <Button
            look="gold"
            aria-label={`Open ${GOODS[id].name.toLowerCase()}`}
            onClick={() => {
              useGame.getState().openSheet(null);
              home.smithy.openGeode(id);
            }}
          >
            Open
          </Button>
        </div>
      ))}
    </>
  );
}

/** One tap, and the hero makes nails until the bars run out or the player walks on. */
function Nails() {
  const { player } = useGame((s) => s.game);
  const count = useLive(() => player.stock.count('nails'));
  const bars = useLive(() =>
    NAIL_BAR_IDS.filter((bar) => player.meets({ skill: 'smithing', level: NAILS[bar].level })).slice(-3),
  );
  return (
    <div className="nails">
      <Picture id="nails" />
      <p>
        <b>Nails</b>
        <small>You have {count}</small>
      </p>
      {bars.map((bar) => (
        <NailButton key={bar} bar={bar} />
      ))}
    </div>
  );
}
/** The same for arrows, and feathers for those that are there. */
function Arrows() {
  const { home, player } = useGame((s) => s.game);
  const count = useLive(() => player.stock.count('arrow'));
  const feathered = useLive(() => player.stock.count('featherarrow'));
  const feathers = useLive(() => player.stock.count('feather'));
  const bars = useLive(() =>
    NAIL_BAR_IDS.filter((bar) => player.meets({ skill: 'crafting', level: ARROWS[bar].level })).slice(-3),
  );
  return (
    <>
      <div className="nails">
        <Picture id="arrow" />
        <p>
          <b>Arrows</b>
          <small>You have {count}</small>
          <small>Takes {ARROW_WOOD} wood</small>
        </p>
        {bars.map((bar) => (
          <NailButton key={bar} bar={bar} what="arrows" />
        ))}
      </div>
      <div className="nails nails--runes">
        <Picture id="featherarrow" />
        <p>
          <b>Feathered arrows</b>
          <small>You have {feathered}</small>
          <small>{feathers || feathered ? 'Fly a quarter further' : 'Wild hens have feathers'}</small>
        </p>
        <PriceButton
          price={{ goods: FEATHERED.cost }}
          aria-label={`Put feathers on ${FEATHERED.gives} arrows`}
          onClick={() => {
            useGame.getState().openSheet(null);
            home.smithy.featherArrows();
          }}
        >
          <Cost goods={FEATHERED.cost} />
          <span>+{FEATHERED.gives}</span>
        </PriceButton>
      </div>
    </>
  );
}
/** From stone, and more of them with a bit of ice crystal. */
function Runes() {
  const { home, player } = useGame((s) => s.game);
  const count = useLive(() => player.stock.count('rune'));
  const kinds = useLive(() =>
    RUNE_IDS.filter((id) => player.meets({ skill: 'crafting', level: RUNES[id].level })),
  );
  return (
    <div className="nails nails--runes">
      <Picture id="rune" />
      <p>
        <b>Runes</b>
        <small>You have {count}</small>
        <small>Every spell takes one</small>
      </p>
      {kinds.map((id) => (
        <PriceButton
          key={id}
          price={{ goods: RUNES[id].cost }}
          aria-label={`Make ${RUNES[id].gives} runes`}
          onClick={() => {
            useGame.getState().openSheet(null);
            home.smithy.makeRunes(id);
          }}
        >
          <Cost goods={RUNES[id].cost} />
          <span>+{RUNES[id].gives}</span>
        </PriceButton>
      ))}
    </div>
  );
}
/** Made once. Before it opens the studs already say what they wait for. */
function Needle() {
  const { home, player } = useGame((s) => s.game);
  const has = useLive(() => home.smithy.hasNeedle);
  const isOpen = useLive(() => player.meets({ skill: 'smithing', level: NEEDLE.level }));
  if (has) return null;
  return (
    <div className="nails">
      <Picture id="needle" />
      <p>
        <b>Needle</b>
        <small>
          {isOpen ? 'One iron bar. For cloth and studs' : <Lock skill="smithing" level={NEEDLE.level} />}
        </small>
      </p>
      <PriceButton
        price={{ goods: NEEDLE.cost }}
        disabled={!isOpen}
        aria-label="Make a needle"
        onClick={() => {
          useGame.getState().openSheet(null);
          home.smithy.makeNeedle();
        }}
      >
        <Cost goods={NEEDLE.cost} />
      </PriceButton>
    </div>
  );
}
function NailButton({ bar, what = 'nails' }: { bar: NailBarId; what?: 'nails' | 'arrows' }) {
  const { home } = useGame((s) => s.game);
  const isArrow = what === 'arrows';
  const { gives } = (isArrow ? ARROWS : NAILS)[bar];
  return (
    <PriceButton
      price={{ goods: isArrow ? arrowCost(bar) : { [bar]: 1 } }}
      aria-label={`Forge ${gives} ${what} from a ${GOODS[bar].name.toLowerCase()}`}
      onClick={() => {
        useGame.getState().openSheet(null);
        if (isArrow) home.smithy.makeArrows(bar);
        else home.smithy.forgeNails(bar);
      }}
    >
      <Picture id={bar} />+{gives}
    </PriceButton>
  );
}

function Ware({ id }: { id: ItemId }) {
  const { home, player } = useGame((s) => s.game);
  const craft = useLive(() => home.smithy.craftOf(id));
  const owned = useLive(() => player.items.count(id));
  const problem = useLive(() => home.smithy.forgeProblem(id));
  const { name, gives, slot } = itemInfo(id);
  const verb = itemInfo(id).forge?.trains === 'crafting' ? 'Make' : 'Forge';
  const starts = isStart(player.items.tierOf(slot), id) ? wareStarts[slot] : undefined;
  const changes = useLive(() => (owned ? [] : changesWith(player.items, { id }, player.xp.combat)));
  if (!craft) return null;
  const { cost, locks, isOpen } = craft;
  const forge = () => {
    // Close first: an open sheet would stop the hero.
    useGame.getState().openSheet(null);
    home.smithy.forge(id);
  };
  return (
    <div className={starts ? 'ware ware--new' : 'ware'}>
      {starts && <em>New skill: {SKILLS[starts].name.toLowerCase()}</em>}
      <Picture id={itemPicture(id)} />
      {owned > 0 && (
        <span className="ware__owned" aria-label={`You have ${owned}`}>
          <Icon name="check" />
          {owned > 1 && owned}
        </span>
      )}
      <b>{name}</b>
      <small>
        {locks.length ? locks.map((need) => <Lock key={need.skill} {...need} />) : problem || gives}
      </small>
      {changes.length > 0 && <Deltas changes={changes} />}
      <PriceButton
        look={owned ? 'sand' : 'gold'}
        price={{ goods: cost }}
        disabled={!isOpen || problem !== ''}
        aria-label={[`${verb} ${name}`, ...locks.map(takes)].join(', ')}
        onClick={forge}
      >
        {entries(cost).length ? <Cost goods={cost} /> : 'Make it'}
      </PriceButton>
    </div>
  );
}
