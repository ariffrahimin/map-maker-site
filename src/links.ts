const MOVED = new Map([
  ['#gate', '/download/'],
  ['#craft', '/features/'],
  ['#workshop', '/features/'],
  ['#maps', '/maps/'],
  ['#rooms', '/maps/'],
  ['#packs', '/art-packs/'],
  ['#latest', '/changelog/'],
]);

/** Where a part of the former one-page site lives now. */
export const oldLink = (hash: string): string | null => MOVED.get(hash) ?? null;

export function followOldLink(): void {
  const to = location.pathname === '/' ? oldLink(location.hash) : null;
  if (to) location.replace(to);
}
