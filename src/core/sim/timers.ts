interface Timer {
  left: number;
  run: () => void;
}

/** "In half a second, do this", in game time. It pauses with the game, unlike setTimeout. */
export class Timers {
  private list: Timer[] = [];

  after(seconds: number, run: () => void): void {
    this.list.push({ left: seconds, run });
  }
  step(dt: number): void {
    if (!this.list.length) return;
    const due: Timer[] = [];
    this.list = this.list.filter((t) => {
      t.left -= dt;
      if (t.left <= 0) due.push(t);
      return t.left > 0;
    });
    for (const t of due) t.run();
  }
}
