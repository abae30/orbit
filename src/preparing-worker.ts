import { buffersOf, prepareTrack } from "./rendering/prepare";
import { BALLS } from "./track/balls";

// Another thread: see preparing.ts.
self.onmessage = ({ data: { ask, ball } }: MessageEvent<{ ask: number; ball: number }>) => {
  const prepared = prepareTrack(BALLS[ball]!.ball);
  self.postMessage({ ask, prepared }, { transfer: buffersOf(prepared) as ArrayBuffer[] });
};
