const createRng = (seed) => {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

const randomInt = (rng, min, max) => Math.floor(rng() * (max - min + 1)) + min;

const chance = (rng, probability) => rng() < probability;

const pick = (rng, items) => items[Math.floor(rng() * items.length)];

const shuffle = (rng, items) => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
};

const weightedPick = (rng, items, weightOf = (item) => item.weight || 1) => {
  const total = items.reduce((sum, item) => sum + Math.max(0, weightOf(item)), 0);
  if (total <= 0) {
    return null;
  }
  let cursor = rng() * total;
  for (const item of items) {
    cursor -= Math.max(0, weightOf(item));
    if (cursor <= 0) {
      return item;
    }
  }
  return items[items.length - 1];
};

const sampleUnique = (rng, items, count, weightOf = (item) => item.weight || 1) => {
  const pool = [...items];
  const chosen = [];
  while (pool.length > 0 && chosen.length < count) {
    const item = weightedPick(rng, pool, weightOf);
    if (!item) {
      break;
    }
    chosen.push(item);
    pool.splice(pool.indexOf(item), 1);
  }
  return chosen;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const roundTo = (value, step) => Math.round(value / step) * step;

module.exports = {
  createRng,
  randomInt,
  chance,
  pick,
  shuffle,
  weightedPick,
  sampleUnique,
  clamp,
  roundTo,
};
