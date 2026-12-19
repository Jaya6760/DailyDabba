import { describe, it, expect, beforeEach, vi } from 'vitest';
import { notify, subscribe, dismiss, getToasts } from '../services/notify';

describe('notify toast store', () => {
  beforeEach(() => {
    for (const toast of getToasts()) {
      dismiss(toast.id);
    }
  });

  it('adds error and success toasts', () => {
    const errId = notify.error('Save failed');
    const okId = notify.success('Saved!');

    const list = getToasts();
    expect(list).toHaveLength(2);
    expect(list[0]).toEqual({ id: errId, kind: 'error', message: 'Save failed' });
    expect(list[1]).toEqual({ id: okId, kind: 'success', message: 'Saved!' });
  });

  it('keeps at most 3 toasts and drops the oldest', () => {
    notify.error('First');
    notify.success('Second');
    notify.error('Third');
    notify.success('Fourth');

    const list = getToasts();
    expect(list).toHaveLength(3);
    expect(list.map(t => t.message)).toEqual(['Second', 'Third', 'Fourth']);
  });

  it('dismiss removes only the targeted toast', () => {
    const id1 = notify.error('One');
    const id2 = notify.success('Two');
    const id3 = notify.error('Three');

    dismiss(id2);

    const list = getToasts();
    expect(list.map(t => t.id)).toEqual([id1, id3]);
  });

  it('notifies subscribers on changes and supports unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    const id = notify.error('Network error');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith([
      { id, kind: 'error', message: 'Network error' },
    ]);

    dismiss(id);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith([]);

    unsubscribe();
    notify.success('After unsubscribe');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
