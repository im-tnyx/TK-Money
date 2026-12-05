export function clearOwnedTarget<T>(current: T | null, owner: T): T | null {
  return current === owner ? null : current;
}
