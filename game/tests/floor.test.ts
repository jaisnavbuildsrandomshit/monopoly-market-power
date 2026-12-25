import { beforeEach, describe, expect, it } from 'vitest';
import type { Toast } from '../src/store/gameStore';
import { claim, speaker, useFloor } from '../src/ui/hud/floor';
import { lineUp, showFor, type Waiting } from '../src/ui/hud/notices';

describe('one voice at a time', () => {
  beforeEach(() => useFloor.setState({ claims: {}, voice: null }));

  it('gives the floor to the most important', () => {
    expect(speaker({})).toBe(null);
    expect(speaker({ hint: 1, notice: 2 })).toBe('notice');
    expect(speaker({ hint: 1, tip: 1, ask: 1 })).toBe('tip');
    expect(speaker({ banner: 1, panel: 1 })).toBe('panel');
  });

  it('passes it on when somebody is done', () => {
    const hint = claim('hint');
    const tip = claim('tip');
    expect(useFloor.getState().voice).toBe('tip');
    tip();
    tip(); // giving it back twice changes nothing
    expect(useFloor.getState().voice).toBe('hint');
    hint();
    expect(useFloor.getState().voice).toBe(null);
  });

  it('waits until the last of a kind is gone', () => {
    const a = claim('panel');
    const b = claim('panel');
    a();
    expect(useFloor.getState().voice).toBe('panel');
    b();
    expect(useFloor.getState().voice).toBe(null);
  });
});

describe('notices', () => {
  const toast = (id: number, kind: Toast['kind'], text = 'x'): Toast => ({ id, kind, title: 't', text, born: 0, ttl: 5000 });
  it('says what matters first', () => {
    const line = lineUp([], [toast(1, 'insight'), toast(2, 'concept'), toast(3, 'error'), toast(4, 'news')], new Set(), 0);
    expect(line.map((w) => w.toast.id)).toEqual([3, 4, 2, 1]);
  });
  it('never says anything twice, and drops old news', () => {
    const line: Waiting[] = lineUp([], [toast(1, 'news')], new Set(), 0);
    expect(lineUp(line, [toast(1, 'news'), toast(2, 'news')], new Set([1]), 10000).map((w) => w.toast.id)).toEqual([2]);
  });
  it('stays as long as it takes to read', () => {
    expect(showFor(toast(1, 'news', 'a'.repeat(100)), 1)).toBeGreaterThan(showFor(toast(1, 'news', 'a'), 1));
    expect(showFor(toast(1, 'news', 'a'.repeat(400)), 1)).toBeLessThanOrEqual(6500);
    expect(showFor(toast(1, 'news'), 3)).toBeLessThan(showFor(toast(1, 'news'), 1));
  });
});
