type Handler<T> = (payload: T) => void;

/** Small typed event bus. The simulation emits facts; rendering, audio and UI react to them. */
export class Emitter<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();
  private readonly always = new Set<() => void>();

  on<K extends keyof Events>(type: K, handler: Handler<Events[K]>): () => void {
    const set = this.handlers.get(type) ?? new Set();
    this.handlers.set(type, set);
    set.add(handler);
    return () => void set.delete(handler);
  }

  /** For whoever only wants to know that something happened. */
  onAny(handler: () => void): () => void {
    this.always.add(handler);
    return () => void this.always.delete(handler);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    // Copy first, so a handler may unsubscribe while it runs.
    for (const handler of [...(this.handlers.get(type) ?? [])]) (handler as Handler<Events[K]>)(payload);
    for (const handler of this.always) handler();
  }
}
