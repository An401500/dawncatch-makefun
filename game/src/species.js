// The lake's eight fish. depth is the band each species prefers, as a
// fraction of the water column (0 = just under the surface, 1 = the bed).
// weight is the relative chance of a bite; strength drives the reel fight;
// value is coins per kilogram, rounded when a catch is landed.
export const SPECIES = [
  { id: 'minnow',  name: 'Glass Minnow',   depth: 0.12, weight: 30, strength: 0.25, size: 0.55, kg: [0.05, 0.2],  value: 14,
    body: '#bfe3ea', belly: '#eef9fb', fin: '#7fb8c9', mark: '#5d93a8', pattern: 'stripe', note: 'Nearly see-through. The lake\'s confetti.' },
  { id: 'perch',   name: 'Ember Perch',    depth: 0.3,  weight: 26, strength: 0.45, size: 0.8,  kg: [0.2, 0.7],   value: 22,
    body: '#e08a4c', belly: '#f7d9ae', fin: '#b85c2e', mark: '#7a3c1e', pattern: 'bars', note: 'Striped like a campfire ember.' },
  { id: 'trout',   name: 'Copper Trout',   depth: 0.45, weight: 18, strength: 0.7,  size: 1.0,  kg: [0.4, 1.4],   value: 34,
    body: '#c97b4a', belly: '#f2ddc0', fin: '#8f4f2a', mark: '#5e3018', pattern: 'spots', note: 'Fights in bright, stubborn runs.' },
  { id: 'carp',    name: 'Mossback Carp',  depth: 0.72, weight: 14, strength: 0.85, size: 1.25, kg: [0.8, 2.6],   value: 26,
    body: '#7d8f57', belly: '#d8ddba', fin: '#55663a', mark: '#3c4a29', pattern: 'scales', note: 'Slow, heavy, faintly green with age.' },
  { id: 'pike',    name: 'Lantern Pike',   depth: 0.55, weight: 9,  strength: 1.05, size: 1.35, kg: [0.9, 3.0],   value: 44,
    body: '#4e7d6b', belly: '#cfe3d2', fin: '#2f5747', mark: '#e8d98a', pattern: 'spots', note: 'A long shadow with a lantern-spotted flank.' },
  { id: 'catfish', name: 'Velvet Catfish', depth: 0.9,  weight: 7,  strength: 1.2,  size: 1.45, kg: [1.2, 4.2],   value: 40,
    body: '#5a5f7d', belly: '#b9bdd3', fin: '#3b3f57', mark: '#2c2f42', pattern: 'plain', whiskers: true, note: 'Lives in the mud and resents visitors.' },
  { id: 'koi',     name: 'Moon Koi',       depth: 0.38, weight: 4,  strength: 0.9,  size: 1.15, kg: [0.7, 2.0],   value: 85,
    body: '#f3ead8', belly: '#fffaf0', fin: '#d9c9a8', mark: '#c8553d', pattern: 'patch', note: 'White as a moonrise. Lucky, supposedly.' },
  { id: 'dawn',    name: 'Golden Dawnfish', depth: 0.62, weight: 1.6, strength: 1.45, size: 1.3, kg: [1.0, 3.4],  value: 160,
    body: '#e9b949', belly: '#fbe7ae', fin: '#c98f1f', mark: '#9a6508', pattern: 'scales', glow: true, note: 'The one every angler here swears they saw.' },
];

// Pick the species that bites, biased by how close the lure depth is to each
// species' preferred band and by the lure upgrade (rarityBoost 0..1).
export function pickSpecies(rng, lureDepthFrac, rarityBoost) {
  let total = 0;
  const weights = SPECIES.map((s) => {
    const closeness = Math.exp(-Math.pow((s.depth - lureDepthFrac) / 0.22, 2));
    const rare = s.weight < 10 ? 1 + rarityBoost * 1.6 : 1;
    const w = s.weight * (0.15 + closeness) * rare;
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

export function rollWeight(rng, species) {
  const [lo, hi] = species.kg;
  // Skew toward the small end; a heavy one should feel earned.
  return lo + (hi - lo) * Math.pow(rng(), 1.6);
}
