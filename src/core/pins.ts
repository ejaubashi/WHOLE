// A triangular lattice keeps the clearance constant around each piston.
export const PIN_STEP = .098;
export const WAVE_SPEED = 1.05;
export const WAVE_LIFE = 3.2;

export function pinSites() {
  const radius = .84;
  const pitch = PIN_STEP * Math.sqrt(3) / 2;
  const limit = Math.ceil(radius / pitch);
  const sites = [];
  for (let row = -limit; row <= limit; row++) {
    for (let col = -limit; col <= limit; col++) {
      const x = PIN_STEP * (col + (row & 1) / 2);
      const y = pitch * row;
      if (x * x + y * y <= radius ** 2) sites.push({ x, y });
    }
  }
  return sites;
}

// Use the same speed and clock as the refracted rings in studioLight.
// A raised lip is followed by a smaller trough, then the piston settles.
export function pinPulse(distance: number, age: number) {
  if (age < 0 || age >= WAVE_LIFE) return 0;
  const phase = distance - age * WAVE_SPEED;
  return .37 * Math.cos(phase * 17) * Math.exp(-34 * phase * phase - age * 1.24);
}

export function pinTip(x: number, y: number, t: number) {
  const r = Math.hypot(x, y);
  const swell = .173 * Math.sin(8 * r - t * 1.31) + .141 * Math.sin(4 * x + 3 * y + t)
    + .098 * r * Math.cos(6 * x - 5 * y - t * 1.45);
  return -.022 - .21 * r * r + swell * (1 - .58 * r * r);
}
