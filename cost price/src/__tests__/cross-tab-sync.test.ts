import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('crossTabSync broadcastCatalogMutation', () => {
  const originalBroadcastChannel = (globalThis as any).BroadcastChannel;
  const originalLocalStorage = (globalThis as any).localStorage;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    if (originalBroadcastChannel === undefined) {
      delete (globalThis as any).BroadcastChannel;
    } else {
      (globalThis as any).BroadcastChannel = originalBroadcastChannel;
    }
    if (originalLocalStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = originalLocalStorage;
    }
  });

  it('delivers once via BroadcastChannel and does not write to localStorage when channel succeeds', async () => {
    const postedMessages: any[] = [];
    const setItem = vi.fn();

    class MockBroadcastChannel {
      name: string;
      constructor(name: string) {
        this.name = name;
      }
      postMessage(msg: any) {
        postedMessages.push(msg);
      }
      addEventListener() {}
      removeEventListener() {}
    }

    (globalThis as any).BroadcastChannel = MockBroadcastChannel;
    (globalThis as any).localStorage = { setItem };

    const { broadcastCatalogMutation } = await import('../services/crossTabSync');
    broadcastCatalogMutation({ action: 'update_gas_config' });

    expect(postedMessages).toHaveLength(1);
    expect(postedMessages[0].type).toBe('CATALOG_MUTATED');
    expect(postedMessages[0].details).toEqual({ action: 'update_gas_config' });
    expect(setItem).not.toHaveBeenCalled();
  });

  it('falls back to localStorage when BroadcastChannel is unavailable', async () => {
    const setItem = vi.fn();
    delete (globalThis as any).BroadcastChannel;
    (globalThis as any).localStorage = { setItem };

    const { broadcastCatalogMutation } = await import('../services/crossTabSync');
    broadcastCatalogMutation({ action: 'update_gas_config' });

    expect(setItem).toHaveBeenCalledTimes(1);
  });
});
