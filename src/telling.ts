/** Work done sooner says nothing: it would only flash. */
const SLOW_MS = 400;
const SHOWN_MS = 4000;

/** What a card or a day says for a while in place of its second line. */
export class Telling {
  text: string | null = null;
  private timer: number | undefined;
  private run = 0;

  constructor(private readonly changed: () => void) {}

  /** While the work goes on, once it takes long. */
  async during<T>(text: string, work: Promise<T>): Promise<T> {
    const run = ++this.run;
    this.after(SLOW_MS, text);
    try {
      return await work;
    } finally {
      // Whatever began later says its own.
      if (run === this.run) {
        window.clearTimeout(this.timer);
        this.set(null);
      }
    }
  }

  briefly(text: string): void {
    this.run += 1;
    this.after(SHOWN_MS, null);
    this.set(text);
  }

  private after(ms: number, text: string | null): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.set(text), ms);
  }
  private set(text: string | null): void {
    if (this.text === text) return;
    this.text = text;
    this.changed();
  }
}
