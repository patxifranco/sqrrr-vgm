const GRIP = 0.05;
const COAST = 1.4;
const TOP = 4;
const CRUISE_FROM = 0.35;
const CRUISE_WAIT = 0.25;
const CRUISE_IN = 0.4, CRUISE_OUT = 0.08;
const CRUISE_GIVE = 0.25;
const CRUISE_EASE = 0.25;

const toward = (dt, time) => 1 - Math.exp(-dt / time);

export function steer(spin, raw, held, dt) {
  if (held) spin.hand += (raw - spin.hand) * toward(dt, GRIP);
  else spin.hand *= Math.exp(-dt / COAST);
  spin.hand = Math.max(-TOP, Math.min(TOP, spin.hand));
  spin.time = spin.hand > CRUISE_FROM ? spin.time + dt : 0;
  const cruising = spin.time > CRUISE_WAIT;
  spin.steady += ((cruising ? 1 : 0) - spin.steady) * toward(dt, cruising ? CRUISE_IN : CRUISE_OUT);
  const wanted = spin.hand > 0 ? spin.hand + (spin.hand ** CRUISE_GIVE - spin.hand) * spin.steady : spin.hand;
  spin.rate += (wanted - spin.rate) * toward(dt, Math.max(0.001, spin.steady * CRUISE_EASE));
  return spin.rate;
}
