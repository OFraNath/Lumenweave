/* Lumenweave — shared palette & tuning constants */

export const PALETTE = {
  indigoDeep: 0x0b0e22,
  indigo: 0x141936,
  indigoSoft: 0x263056,
  slate: 0x232a4a,
  slateDark: 0x1a2038,
  gold: 0xffc857,
  amber: 0xf59e0b,
  goldDim: 0x8a6a2f,
  cyan: 0x4fd1c5,
  cyanHot: 0x38bdf8,
  moon: 0x8fb3ff,
  cape: 0xc07f30,
  capeDark: 0x8f5c22,
  brass: 0xb08d57,
};

export const TUNING = {
  walkSpeed: 4.4,
  accel: 14,
  gravity: -20,
  killDepth: 26,          // below island top → void
  chargeMax: 100,
  chargeDrain: 7.5,       // per second while weaving
  chargeRegen: 6.5,       // per second while idle
  pulseCost: 18,
  beamRange: 34,
  beamTolerance: 0.30,    // radians of aim slack
  missHintAfter: 2.6,     // seconds of failed weave attempts before coaching
  weaveRate: 0.34,        // tension per second at perfect aim
  camDist: 7.4,
  camHeight: 3.4,
};

export const ACTS = [
  { name: 'I · THE FIRST THREAD', line: 'a single golden filament, spun from nothing' },
  { name: 'II · THE FRACTURED LOOM', line: 'wild light drifts — steady it with a pulse' },
  { name: 'III · THE ASCENT', line: 'the loom climbs toward sleeping stars' },
  { name: 'FINAL · THE WOVEN STARLIGHT', line: 'raise the lantern. mend the sky.' },
];