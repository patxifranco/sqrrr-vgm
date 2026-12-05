export const TURN = 280;
const GRIP = 0.05;
const COAST = 1.4;
const TOP = 4 * TURN;
const CRUISE_FROM = 0.35 * TURN;
const CRUISE_WAIT = 0.25;
const CRUISE_IN = 0.4, CRUISE_OUT = 0.08;
const CRUISE_GIVE = 0.5;
const CRUISE_EASE = 0.2;
const PACE_LAPS = 2;
const PACE_MIN = 0.75 * TURN, PACE_MAX = 1.6 * TURN;
const PACE_GIVE = 0.75;

const toward = (dt, time) => 1 - Math.exp(-dt / time);

export const fresh = () => ({ hand: 0, time: 0, steady: 0, rate: 0, clock: 0, swept: 0, trail: [], pace: 0 });

function lap(spin) {
  const trail = spin.trail, from = spin.swept - 360;
  while (trail.length > 1 && trail[1].swept <= from) trail.shift();
  if (trail.length < 2 || trail[0].swept > from) return 0;
  const [a, b] = trail;
  return 360 / (spin.clock - (a.at + (b.at - a.at) * (from - a.swept) / (b.swept - a.swept)));
}

export function steer(spin, raw, held, dt) {
  if (held) spin.hand += (raw - spin.hand) * toward(dt, GRIP);
  else spin.hand *= Math.exp(-dt / COAST);
  spin.hand = Math.max(-TOP, Math.min(TOP, spin.hand));
  spin.clock += dt;
  if (spin.hand > CRUISE_FROM) {
    spin.time += dt;
    spin.swept += spin.hand * dt;
    spin.trail.push({ at: spin.clock, swept: spin.swept });
  } else {
    spin.time = 0;
    spin.swept = 0;
    spin.trail.length = 0;
  }
  const cruising = spin.time > CRUISE_WAIT;
  spin.steady += ((cruising ? 1 : 0) - spin.steady) * toward(dt, cruising ? CRUISE_IN : CRUISE_OUT);
  const loop = lap(spin);
  if (loop && !spin.pace && spin.swept >= PACE_LAPS * 360) spin.pace = Math.max(PACE_MIN, Math.min(PACE_MAX, loop));
  const plain = spin.hand / TURN;
  const even = loop ? (loop / (spin.pace || TURN)) ** PACE_GIVE : (spin.hand / (spin.pace || TURN)) ** CRUISE_GIVE;
  const wanted = spin.hand > 0 ? plain + (even - plain) * spin.steady : plain;
  spin.rate += (wanted - spin.rate) * toward(dt, Math.max(0.001, spin.steady * CRUISE_EASE));
  return spin.rate;
}
