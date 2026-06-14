import { describe, expect, it, vi } from 'vitest';

import { flushRegistered, registerExitFlush } from '../src/exit.js';

describe('exit flush registry', () => {
  it('uses flushExit for keepalive and flush otherwise on registered targets', () => {
    const target = {
      flush: vi.fn<() => Promise<void>>(async () => {}),
      flushExit: vi.fn<() => void>(),
    };
    registerExitFlush(target);

    flushRegistered(true);
    expect(target.flushExit).toHaveBeenCalledTimes(1);
    expect(target.flush).not.toHaveBeenCalled();

    flushRegistered(false);
    expect(target.flush).toHaveBeenCalledTimes(1);
  });
});
