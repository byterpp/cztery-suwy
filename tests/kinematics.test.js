import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CROWN, CYL_OFFSET, DEG, EXHAUST_CENTER, HEAD, INTAKE_CENTER, ROD, SEAT_Y, SEAT_Z, THROW, TILT, mod, pinHeight, pressure, valveLift, volume,
} from '../src/engine/kinematics.js';

test('piston travels exactly one stroke', () => {
  assert.ok(Math.abs(pinHeight(0) - (THROW + ROD)) < 1e-9);
  assert.ok(Math.abs(pinHeight(0) - pinHeight(180) - 2 * THROW) < 1e-9);
  assert.ok(Math.abs(volume(0)) < 1e-9 && Math.abs(volume(180) - 1) < 1e-9);
});

test('piston never touches the head', () => {
  for (let a = 0; a < 720; a++) assert.ok(pinHeight(a) + CROWN < HEAD);
});

test('valves never touch the piston, including the overlap at top dead centre', () => {
  const radius = 0.15;
  for (let a = 0; a < 720; a++) {
    for (const center of [INTAKE_CENTER, EXHAUST_CENTER]) {
      const lift = valveLift(a, center);
      if (lift === 0) continue;
      // lowest point of the tilted valve head
      const edge = SEAT_Y - lift * Math.cos(TILT) - radius * Math.sin(TILT) - 0.012;
      assert.ok(edge > pinHeight(a) + CROWN, `contact at ${a} deg`);
    }
  }
  assert.ok(SEAT_Z > 0 && DEG > 0);
});

test('valves open in the right strokes and stay shut during combustion', () => {
  assert.ok(valveLift(90, INTAKE_CENTER) > 0.1);
  assert.ok(valveLift(630, EXHAUST_CENTER) > 0.1);
  for (let a = 260; a < 460; a++) {
    assert.equal(valveLift(a, INTAKE_CENTER), 0);
    assert.equal(valveLift(a, EXHAUST_CENTER), 0);
  }
});

test('firing order is 1-3-4-2, evenly spaced', () => {
  const order = CYL_OFFSET.map((o, i) => [mod(360 + o, 720), i + 1]).sort((a, b) => a[0] - b[0]);
  const first = order.findIndex(([, n]) => n === 1);
  assert.deepEqual([...order.slice(first), ...order.slice(0, first)].map(([, n]) => n), [1, 3, 4, 2]);
  assert.deepEqual(order.map(([a]) => a), [0, 180, 360, 540]);
});

test('pressure peaks just after ignition and has no jumps', () => {
  let peak = 0;
  for (let a = 0; a < 720; a++) if (pressure(a) > pressure(peak)) peak = a;
  assert.ok(peak > 360 && peak < 390, `peak at ${peak}`);
  for (let a = 0; a < 719; a++) assert.ok(Math.abs(pressure(a + 1) - pressure(a)) < 6, `jump at ${a}`);
});
