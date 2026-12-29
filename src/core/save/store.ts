/** The storage a save needs. Capacitor Preferences on devices and the web, a Map in tests. */
export interface KeyValueStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

/** Upgrades data from the version it is keyed by to the next one. */
export type Migrations = Record<number, (data: unknown) => unknown>;

export interface SaveOptions<T> {
  storage: KeyValueStorage;
  key: string;
  version: number;
  migrations: Migrations;
  /** Validates migrated data. Throws when it does not fit. */
  parse: (data: unknown) => T;
  defaults: () => T;
  now: () => number;
}

export type LoadStatus = 'ok' | 'new' | 'migrated' | 'corrupt' | 'from-newer-version';

export interface LoadResult<T> {
  data: T;
  status: LoadStatus;
  /** When the save was written, to work out what happened while the game was closed. Null without a save. */
  savedAt: number | null;
}

interface Envelope {
  version: number;
  savedAt: number;
  data: unknown;
}

function openEnvelope(raw: string): Envelope {
  const value = JSON.parse(raw) as Partial<Envelope> | null;
  if (
    !value ||
    typeof value !== 'object' ||
    !Number.isInteger(value.version) ||
    typeof value.savedAt !== 'number' ||
    !('data' in value)
  ) {
    throw new Error('Not a save file');
  }
  return value as Envelope;
}

/**
 * Versioned saves. Rules: never lose a player's data without a copy, and never overwrite a save
 * written by a newer app version (which happens when a web tab is stale or an update rolls back).
 */
export class SaveStore<T> {
  private readonly options: SaveOptions<T>;
  private readOnly = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(options: SaveOptions<T>) {
    for (let v = 1; v < options.version; v++) {
      if (!options.migrations[v]) throw new Error(`Missing save migration from version ${v}`);
    }
    this.options = options;
  }

  async load(): Promise<LoadResult<T>> {
    const { storage, key, version, migrations, parse, defaults } = this.options;
    const raw = await storage.get(key);
    if (raw === null) return { data: defaults(), status: 'new', savedAt: null };
    try {
      const envelope = openEnvelope(raw);
      if (envelope.version > version) {
        this.readOnly = true;
        return { data: defaults(), status: 'from-newer-version', savedAt: null };
      }
      let data = envelope.data;
      for (let v = envelope.version; v < version; v++) data = migrations[v]!(data);
      return {
        data: parse(data),
        status: envelope.version < version ? 'migrated' : 'ok',
        savedAt: envelope.savedAt,
      };
    } catch {
      await storage.set(`${key}.corrupt`, raw);
      return { data: defaults(), status: 'corrupt', savedAt: null };
    }
  }

  /** Writes run one after another, so an old state can never land on top of a new one. */
  save(data: T): Promise<void> {
    if (this.readOnly) return Promise.resolve();
    const { storage, key, version, now } = this.options;
    const envelope: Envelope = { version, savedAt: now(), data };
    const raw = JSON.stringify(envelope);
    const write = this.queue.then(() => storage.set(key, raw));
    this.queue = write.catch(() => undefined);
    return write;
  }
}
