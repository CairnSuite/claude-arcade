// Every number that shapes the feel, in one place.
export const T = {
  // car
  vmax: 17, accel: 23, brake: 30, reverse: 6, roll: 1.1,
  radius: 4.5, yawMax: 3.45, yawResp: 10,
  gripHi: 9.5, gripLo: 3.7, carry: 0.74,
  carR: 0.8,
  // trail
  trailLen: 60, trailStep: 0.34, trailFade: 13, tail: 0.95, heatUp: 1 / 1.75, heatDown: 1 / 2.2,
  // loops. A first-time player gets the "easy" extras on top until a few loops have closed.
  minArea: 9, minArc: 8.5, touch: 0.9, gap: 4.4, aim: 0.86, great: 165, perfect: 0.93, eightT: 3.2, chainT: 5,
  easyTouch: 1.9, easyGap: 4.5, easyLoops: 4,
  pop: 0.36, // world seconds from the snap to the pop (0.62 real seconds, part of it in slow motion)
  // progress: a night is ready when fresh paint + friends add up to 1
  paintShare: 0.62, paintGoal: 0.62, sleeperGlow: 0.024, moteGlow: 0.006, catGlow: 0.04, repaint: 0.12,
  bouquet: [5, 6, 7, 7, 8, 8],
  // dawn
  dawnStart: 70, dawnMax: 100,
};
