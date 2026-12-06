/** Interaction distances in dp; unrelated settings retain their established default. */
export const SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE = { standard: 8, currency: 16 } as const;

type ElasticPullDependencies = {
  platform: string;
  reduceMotion: boolean;
  captureDistance?: number;
  getScrollOffset: () => number;
  setOffset: (offset: number) => void;
  stopAnimation: () => void;
  resetAnimation: () => void;
};

export function createAndroidElasticPull({
  platform, reduceMotion, captureDistance = SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.standard, getScrollOffset, setOffset, stopAnimation, resetAnimation,
}: ElasticPullDependencies) {
  return {
    shouldCapture(dx: number, dy: number) {
      return platform === 'android' && !reduceMotion && getScrollOffset() <= 0
        && dy > captureDistance && dy > Math.abs(dx) * 1.5;
    },
    grant: stopAnimation,
    move(dy: number) {
      setOffset(Math.min(56, Math.max(0, dy * 0.24)));
    },
    release: resetAnimation,
  };
}
