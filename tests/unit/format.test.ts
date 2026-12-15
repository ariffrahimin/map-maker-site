import { describe, expect, it } from 'vitest';
import { formatSize } from '../../src/format';

describe('formatSize', () => {
  it('rounds bytes to whole megabytes', () => {
    expect(formatSize(22769251)).toBe('22 MB');
    expect(formatSize(21281846)).toBe('20 MB');
    expect(formatSize(0)).toBe('0 MB');
  });
});
