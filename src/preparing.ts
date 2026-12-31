import { type PreparedTrack, prepareTrack } from "./rendering/prepare";
import { BALLS } from "./track/balls";

export interface Preparer {
  /** All that it takes to draw a ball, by its index. */
  prepare(ball: number): Promise<PreparedTrack>;
  /** Get the balls beside this one ready, as the likeliest to be chosen next, and forget the others. */
  expectBeside(ball: number): Promise<void>;
}

/**
 * Works out how to draw balls on another thread, so that play goes on meanwhile. Where
 * the browser will not do that, it is done here, only once asked for, and play waits.
 */
export function createPreparer(): Preparer {
  const here = (ball: number) => prepareTrack(BALLS[ball]!.ball);
  const waiting = new Map<number, (prepared: PreparedTrack) => void>();
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./preparing-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<{ ask: number; prepared: PreparedTrack }>) => {
      waiting.get(data.ask)?.(data.prepared);
      waiting.delete(data.ask);
    };
  } catch {
    // Then without one.
  }
  let asked = 0;
  const work = (ball: number) =>
    new Promise<PreparedTrack>((resolve, reject) => {
      const alone = () => {
        try {
          resolve(here(ball));
        } catch (error) {
          reject(error);
        }
      };
      if (!worker) return alone();
      const ask = asked++;
      waiting.set(ask, resolve);
      worker.addEventListener(
        "error",
        () => {
          worker = null;
          if (waiting.delete(ask)) alone();
        },
        { once: true },
      );
      worker.postMessage({ ask, ball });
    });
  const ready = new Map<number, Promise<PreparedTrack>>();
  function prepare(ball: number) {
    let prepared = ready.get(ball);
    if (!prepared) {
      prepared = work(ball);
      ready.set(ball, prepared);
      // Not to be given again if it failed.
      prepared.catch(() => ready.delete(ball));
    }
    return prepared;
  }

  let middle = -1;
  return {
    prepare,
    async expectBeside(ball) {
      middle = ball;
      for (const known of ready.keys()) if (Math.abs(known - ball) > 1) ready.delete(known);
      // One at a time, so that a ball chosen meanwhile waits for one at most.
      for (const beside of [ball + 1, ball - 1]) {
        if (worker && middle === ball && BALLS[beside]) await prepare(beside);
      }
    },
  };
}
