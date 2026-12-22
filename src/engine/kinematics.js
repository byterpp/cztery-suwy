// Dimensions and kinematics of an inline-four DOHC engine. Unit = cylinder spacing.
// Crank axis: X, cylinder axis: Y, intake: +Z, exhaust: -Z.
export const DEG = Math.PI / 180;

export const CYL_X = [-1.5, -0.5, 0.5, 1.5];
// Firing order 1-3-4-2: cycle offset of every cylinder in crank degrees.
export const CYL_OFFSET = [0, 540, 180, 360];

export const THROW = 0.42; // crank throw
export const ROD = 1.35; // connecting rod length
export const BORE = 0.4; // cylinder radius
export const CROWN = 0.23; // wrist pin to piston crown
export const DECK = 2.07; // top face of the block
export const HEAD = 2.1; // bottom face of the head
export const HEAD_TOP = 2.74;

export const TILT = 22 * DEG; // valve angle
export const SEAT_Z = 0.2;
export const SEAT_Y = HEAD + SEAT_Z * Math.tan(TILT);
const CAM_BASE = 0.13;
const CAM_NOSE = 0.06;
const CAM_REACH = 0.2;
export const CAM = { base: CAM_BASE, nose: CAM_NOSE, reach: CAM_REACH };
export const BUCKET_TOP = 1.02; // top of the bucket, measured from the seat along the valve axis
export const CAM_Z = SEAT_Z + Math.sin(TILT) * (BUCKET_TOP + CAM_BASE);
export const CAM_Y = SEAT_Y + Math.cos(TILT) * (BUCKET_TOP + CAM_BASE);

export const INTAKE_CENTER = 105;
export const EXHAUST_CENTER = 615;

export const mod = (a, n) => ((a % n) + n) % n;

/** Wrist pin height for a crank angle in degrees (0 = top dead centre). */
export function pinHeight(deg) {
  const s = Math.sin(deg * DEG) * THROW;
  return Math.cos(deg * DEG) * THROW + Math.sqrt(ROD * ROD - s * s);
}

/** Valve lift: the lobe (hull of two circles) projected on the axis of a flat bucket. */
export function valveLift(cycleDeg, centerDeg) {
  const d = mod(cycleDeg - centerDeg + 360, 720) - 360;
  return Math.max(0, CAM_REACH * Math.cos((d / 2) * DEG) + CAM_NOSE - CAM_BASE);
}

/** Relative volume: 0 at top dead centre, 1 at bottom dead centre. */
export function volume(cycleDeg) {
  const top = THROW + ROD;
  return (top - pinHeight(cycleDeg)) / (2 * THROW);
}

/** Simplified cylinder pressure (bar) for the p-V diagram. */
export function pressure(cycleDeg) {
  const c = mod(cycleDeg, 720);
  const eps = 10;
  const v = (volume(c) * (eps - 1) + 1) / eps; // 0.1 .. 1
  if (c < 180) return 0.9;
  if (c < 350) return 0.95 * Math.pow(1 / v, 1.32);
  const peak = 62;
  if (c < 378) {
    const t = (c - 350) / 28;
    const s = t * t * (3 - 2 * t);
    return 0.95 * Math.pow(1 / v, 1.32) * (1 - s) + peak * s;
  }
  const v0 = (volume(378) * (eps - 1) + 1) / eps;
  const exp = peak * Math.pow(v0 / v, 1.28);
  if (c < 500) return exp;
  if (c < 560) {
    const t = (c - 500) / 60;
    return exp * (1 - t) + 1.15 * t;
  }
  return 1.15;
}
