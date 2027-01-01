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

interface Readable<T> extends LoadResult<T> {
  status: 'ok' | 'migrated';
}
interface Unreadable {
  data: null;
  status: 'corrupt' | 'from-newer-version';
  savedAt: null;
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
    const { storage, key, defaults } = this.options;
    const raw = await storage.get(key);
    if (raw === null) return { data: defaults(), status: 'new', savedAt: null };
    const read = this.read(raw);
    if (read.status === 'from-newer-version') this.readOnly = true;
    if (read.status === 'corrupt') await storage.set(`${key}.corrupt`, raw);
    return read.status === 'ok' || read.status === 'migrated' ? read : { ...read, data: defaults() };
  }

  /** What a save file holds, without a change to what is stored here. */
  read(raw: string): Readable<T> | Unreadable {
    const { version, migrations, parse } = this.options;
    try {
      const envelope = openEnvelope(raw);
      if (envelope.version > version) return { data: null, status: 'from-newer-version', savedAt: null };
      let data = envelope.data;
      for (let v = envelope.version; v < version; v++) data = migrations[v]!(data);
      return {
        data: parse(data),
        status: envelope.version < version ? 'migrated' : 'ok',
        savedAt: envelope.savedAt,
      };
    } catch {
      return { data: null, status: 'corrupt', savedAt: null };
    }
  }
  /** The text of a save file. */
  write(data: T): string {
    const { version, now } = this.options;
    const envelope: Envelope = { version, savedAt: now(), data };
    return JSON.stringify(envelope);
  }
  /** Puts a save file in the place of what is stored, which is kept under another key. Nothing is saved after it. */
  async replace(raw: string): Promise<void> {
    const { storage, key } = this.options;
    this.readOnly = true;
    await this.queue;
    const old = await storage.get(key);
    if (old !== null) await storage.set(`${key}.before`, old);
    await storage.set(key, raw);
  }

  /** Writes run one after another, so an old state can never land on top of a new one. */
  save(data: T): Promise<void> {
    if (this.readOnly) return Promise.resolve();
    const { storage, key } = this.options;
    const raw = this.write(data);
    const write = this.queue.then(() => storage.set(key, raw));
    this.queue = write.catch(() => undefined);
    return write;
  }
}
