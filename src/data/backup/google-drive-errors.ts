export class DriveProviderError extends Error {
  constructor(readonly category: 'authorization' | 'missing' | 'conflict' | 'rate-limit' | 'quota' | 'server' | 'uncertain' | 'invalid') {
    super(`Google Drive ${category}`);
  }
}
