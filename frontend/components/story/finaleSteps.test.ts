import { describe, expect, test } from 'bun:test';
import { pickRewardSteps } from './finaleSteps';

const heroes = (count: number) => Array.from({ length: count }, (_, index) => `hero-${index + 1}`);

describe('pickRewardSteps', () => {
  test('a single hero sees up to three treasure cards', () => {
    expect(pickRewardSteps(heroes(1), ['artifact', 'journey', 'crown', 'shards'])).toEqual(['hero-1', 'artifact', 'journey', 'crown']);
  });

  test('four heroes never push the found treasure out', () => {
    expect(pickRewardSteps(heroes(4), ['artifact'])).toEqual([...heroes(4), 'artifact']);
    expect(pickRewardSteps(heroes(4), ['artifact', 'journey', 'crown'])).toEqual([...heroes(4), 'artifact', 'journey']);
  });

  test('nothing earned means nothing to celebrate', () => {
    expect(pickRewardSteps([], [])).toEqual([]);
  });
});
