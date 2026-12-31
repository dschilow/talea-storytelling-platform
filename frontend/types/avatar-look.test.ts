// @ts-ignore Bun test helpers are runtime-only.
import { describe, expect, test } from 'bun:test';

import { DEFAULT_AVATAR_FORM_DATA, formDataToDescription, formDataToVisualProfile, startingLook, type AvatarFormData } from './avatarForm';

const figure = (change: Partial<AvatarFormData>): AvatarFormData => ({ ...DEFAULT_AVATAR_FORM_DATA, name: 'Test', ...change });
const chosen = (characterType: AvatarFormData['characterType'], change: Partial<AvatarFormData> = {}) =>
  figure({ characterType, ...startingLook(characterType, DEFAULT_AVATAR_FORM_DATA), ...change });

describe('the look of a new figure', () => {
  test('a robot has no hair and its colour reaches the painter', () => {
    const text = formDataToDescription(chosen('robot'));
    expect(text).not.toContain('hair');
    expect(text).toContain('gray metal body');
    expect(formDataToDescription(chosen('dragon', { skinTone: 'golden' }))).toContain('golden scales');
    expect(formDataToVisualProfile(chosen('robot')).skin.tone).toBe('gray metal body');
  });

  test('a fairy keeps the skin and hair that were already chosen', () => {
    const before = figure({ skinTone: 'dark', hairColor: 'red', hairStyle: 'curly' });
    expect(startingLook('fairy', before)).toEqual({ skinTone: 'dark', hairColor: 'red', hairStyle: 'curly' });
    expect(formDataToDescription(figure({ characterType: 'fairy', skinTone: 'dark' }))).toContain('dark skin');
  });

  test('hair comes back after trying out a robot', () => {
    const robot = chosen('robot');
    expect(startingLook('human', robot)).toEqual({ skinTone: 'medium', hairColor: 'brown', hairStyle: 'short' });
  });

  test('people and animals are described as before', () => {
    expect(formDataToDescription(DEFAULT_AVATAR_FORM_DATA)).toBe('young child male human, average height (130cm), average build, brown short hair, brown eyes, medium skin');
    expect(formDataToDescription(chosen('fox'))).toContain('orange fur');
  });
});
