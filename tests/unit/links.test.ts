import { expect, it } from 'vitest';
import { oldLink } from '../../src/links';

it.each([
  ['#gate', '/download/'], ['#craft', '/features/'], ['#workshop', '/features/'], ['#maps', '/maps/'], ['#rooms', '/maps/'],
  ['#packs', '/art-packs/'], ['#latest', '/changelog/'], ['', null], ['#top', null], ['#constructor', null],
])('the old link /%s leads to %s', (hash, to) => {
  expect(oldLink(hash)).toBe(to);
});
