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
  platform, reduceMotion, captureDistance = 8, getScrollOffset, setOffset, stopAnimation, resetAnimation,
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
