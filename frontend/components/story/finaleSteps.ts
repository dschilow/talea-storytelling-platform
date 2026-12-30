/** Reward cards shown one after the other; beyond this it stops being a moment. */
export const MAX_REWARD_STEPS = 4;
/** With many heroes the treasure still keeps its place: four growth cards used to push it out. */
const MIN_TREASURE_STEPS = 2;

/** One growth card per hero (the wizard allows four), then the treasure cards that fit. */
export function pickRewardSteps<T>(growth: T[], treasure: T[]): T[] {
  const heroes = growth.slice(0, MAX_REWARD_STEPS);
  return [...heroes, ...treasure.slice(0, Math.max(MIN_TREASURE_STEPS, MAX_REWARD_STEPS - heroes.length))];
}
