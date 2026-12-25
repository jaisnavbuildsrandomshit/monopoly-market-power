import { describe, expect, it } from 'vitest';
import { CROWN, FAR, NEAR, poseFor, project, SIDE_CROWN } from '../src/three/framing';
import { glassOf, shapeOf } from '../src/ui/hud/shape';

const SCREENS: [number, number][] = [[390, 844], [360, 640], [412, 915], [320, 568], [768, 1024], [844, 390], [667, 375], [932, 430], [1280, 720], [1024, 768], [1920, 1080], [2560, 1080]];

describe('the shape of the screen', () => {
  it('knows upright, sideways and roomy', () => {
    expect([shapeOf(390, 844), shapeOf(768, 1024), shapeOf(844, 390), shapeOf(1280, 720)]).toEqual(['tall', 'tall', 'low', 'desk']);
    // A laptop with the page zoomed to 200 %.
    expect(shapeOf(640, 360)).toBe('low');
  });
  it('keeps clear of the notch', () => {
    const plain = glassOf(390, 844);
    const notch = glassOf(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    expect(notch.room.top - plain.room.top).toBe(47);
    expect(notch.room.bottom).toBeGreaterThan(plain.room.bottom);
  });
});

describe('framing', () => {
  for (const [w, h] of SCREENS) {
    const g = glassOf(w, h);
    it(`shows the face across the table and the whole board at ${w}x${h}`, () => {
      const pose = poseFor(g, false);
      const crown = project(pose, g, CROWN);
      const near = project(pose, g, NEAR);
      const far = project(pose, g, FAR);
      expect(crown.y).toBeGreaterThan(g.room.top);
      expect(crown.y).toBeLessThan(g.room.top + 60);
      expect(near.x).toBeLessThanOrEqual(w);
      expect(near.y).toBeLessThanOrEqual(h - g.room.bottom + 1);
      expect(near.y).toBeGreaterThan(h - g.room.bottom - (g.shape === 'tall' ? h * 0.2 : 20));
      // The chin stays above the board.
      expect(far.y).toBeGreaterThan(project(pose, g, [0, 20, -30]).y);
    });
    it(`shows the whole board from above at ${w}x${h}`, () => {
      const pose = poseFor(g, true);
      const near = project(pose, g, NEAR);
      const far = project(pose, g, FAR);
      expect(near.x).toBeLessThanOrEqual(w);
      expect(near.y).toBeLessThanOrEqual(h - g.room.bottom + 1);
      expect(far.y).toBeGreaterThanOrEqual(g.room.top - 1);
    });
  }
  it('leans back for a standoff: every face and the cards between them above the sheet', () => {
    for (const [w, h] of SCREENS) {
      const g = glassOf(w, h);
      if (g.shape === 'tall') continue; // upright, the faces are above the sheet as it is
      const pose = poseFor(g, false, true);
      expect(project(pose, g, CROWN).y).toBeGreaterThan(g.room.top);
      expect(project(pose, g, SIDE_CROWN).y).toBeGreaterThan(g.room.top);
      expect(project(pose, g, [0, 0.65, 0]).y).toBeLessThan(h * 0.6);
      expect(poseFor(g, false).pitch).not.toBe(pose.pitch);
    }
  });
  it('fills the width of a phone', () => {
    const g = glassOf(390, 844);
    expect(project(poseFor(g, false), g, NEAR).x).toBeGreaterThan(380);
  });
});
