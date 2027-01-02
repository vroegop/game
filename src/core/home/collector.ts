import {
  BAR_IDS,
  COVE,
  ENTRY_IDS,
  entryId,
  ISLET_IDS,
  pieceInfo,
  ROCK_KINDS,
  STONE_IDS,
  SUIT_IDS,
  TREE_FINDS,
  suitInfo,
  WILD_ONES,
  WOOD_IDS,
  type BarId,
  type BookPageId,
  type DeedId,
  type EntryId,
  type GoodId,
  MEAL_IDS,
} from '../data';
import type { HomeSim } from './home';
import { whoIn } from './livestock';

/** Seconds between two looks at what the player has. */
const EVERY = 1;
const KNOWN: ReadonlySet<string> = new Set(ENTRY_IDS);
const MATERIALS: readonly GoodId[] = [...WOOD_IDS, ...ROCK_KINDS, ...BAR_IDS];
/** Whoever forged something of a metal had its bar, also in a game from before there was a book. */
const MADE_OF: Partial<Record<BarId, DeedId>> = {
  bar: 'forge',
  bronzebar: 'forge:bronze',
  ironbar: 'armor',
  steelbar: 'forge:steel',
  goldbar: 'jewel',
  froststeelbar: 'forge:froststeel',
  embersteelbar: 'forge:embersteel',
  starbar: 'forge:starmetal',
};

/**
 * Keeps the collection book. Now and then it looks at everything that the player has, grew, met and found, so no
 * rule anywhere else has to know that there is a book. What was written down stays, also when it is sold or taken down.
 */
export class Collector {
  private readonly home: HomeSim;
  private due = EVERY;

  constructor(home: HomeSim) {
    this.home = home;
  }

  /** Writes down what was there before the game opened. Nobody needs to hear about that. */
  catchUp(): void {
    this.home.player.book.add(this.inSight());
    this.home.player.countGlory();
  }
  step(dt: number): void {
    this.due -= dt;
    if (this.due > 0) return;
    this.due = EVERY;
    this.look();
  }
  look(): void {
    const { player } = this.home;
    const { book } = player;
    const [stage, full] = [book.stage, book.fullPages.length];
    const news = book.add(this.inSight());
    if (!news.length) return;
    for (const id of news) book.fresh.add(id);
    const { events } = this.home;
    events.emit('collected', { ids: news });
    const pages = new Set(news.map((id) => id.split(':')[0] as BookPageId));
    if (book.fullPages.length > full)
      for (const page of pages) if (book.isFull(page)) events.emit('pageFull', { page });
    if (book.stage > stage) events.emit('bookGrew', { stage: book.stage });
    player.countGlory();
  }

  /** Everything that the player has or knows now. */
  private inSight(): EntryId[] {
    const { player, pieces, explorer, village, plants, helpers, folk, greatFires, elders, bones, orders } =
      this.home;
    const { stock, items, energy, quests, hunts } = player;
    const all: EntryId[] = [];
    const add = (page: BookPageId, ids: Iterable<string>) => {
      for (const id of ids) all.push(entryId(page, id));
    };
    add('fish', Object.keys(player.fish));
    add('crops', Object.keys(player.crops));
    add('meals', new Set([...MEAL_IDS.filter((id) => stock.everywhere(id)), ...energy.meals]));
    add(
      'animals',
      pieces.barns.flatMap((barn) => barn.barn.animals.map(({ coat }) => `${whoIn(barn)}-${coat}`)),
    );
    add(
      'animals',
      WILD_ONES.filter((id) => quests.did(id)),
    );
    const had = (id: GoodId) => stock.everywhere(id) > 0;
    add(
      'materials',
      MATERIALS.filter((id) => had(id) || quests.did(MADE_OF[id as BarId] ?? (id as DeedId))),
    );

    const copies = [
      ...Object.values(items.worn),
      ...items.bag,
      ...items.chest,
      ...pieces.list.flatMap(({ suit }) => suit ?? []),
    ];
    const inJewels = new Set(copies.map(({ stone }) => stone?.id));
    add(
      'stones',
      STONE_IDS.filter((id) => had(id) || inJewels.has(id)),
    );
    const owned = new Set<string>(copies.map(({ id }) => id));
    add(
      'gear',
      SUIT_IDS.filter((id) => suitInfo(id).items.every((item) => owned.has(item))),
    );
    add('gear', owned);

    const stands = new Set(pieces.list.map(({ id }) => id));
    for (const id of stands) {
      const { style } = pieceInfo(id);
      add('home', [style ? `style-${style}` : id]);
    }
    add(
      'trophies',
      hunts.known.flatMap((id) => Array.from({ length: hunts.rankOf(id) }, (_, i) => `${id}-${i + 1}`)),
    );
    add('places', explorer.found);
    add(
      'places',
      explorer.regions.map((id) => `region-${id}`),
    );
    add(
      'places',
      explorer.stones.map((id) => `stone-${id}`),
    );
    add(
      'places',
      ISLET_IDS.filter((id) => plants.outer[id].known).map((id) => `islet-${id}`),
    );
    if (village.known) add('places', [COVE]);
    add(
      'friends',
      helpers.map(({ id }) => id),
    );
    add(
      'friends',
      folk.living.map(({ id }) => id),
    );
    add(
      'woods',
      elders.found.map(({ id }) => `elder-${id}`),
    );
    add(
      'woods',
      TREE_FINDS.filter((id) => quests.did(id)),
    );
    add('woods', player.finds.curios);
    add(
      'smithy',
      (['fine', 'masterpiece'] as const).filter((id) => quests.did(id)),
    );
    add('smithy', orders.pleased);
    add('deep', Object.keys(player.finds.minerals));
    add(
      'deep',
      bones.out.map(({ id }) => `bone-${id}`),
    );
    add(
      'fires',
      greatFires.list.filter(({ isLit }) => isLit).map(({ id }) => id),
    );
    return all.filter((id) => KNOWN.has(id));
  }
}
