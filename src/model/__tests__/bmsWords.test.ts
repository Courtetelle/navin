import { expect, test } from 'vitest';

import {
  directionSpan,
  directionWords,
  halfOf,
  meanDirection,
  milesWords,
  partWords,
  swellLength,
  turnOf,
  turnWord,
  visibilityWords,
} from '../bmsWords.ts';

test('directions in full words, as the BMS writes them (K3)', () => {
  expect(directionWords(0)).toBe('Nord');
  expect(directionWords(341)).toBe('Nord-Nord-Ouest');
  expect(directionWords(225)).toBe('Sud-Ouest');
  expect(directionWords(292)).toBe('Ouest-Nord-Ouest');
  expect(directionWords(-90)).toBe('Ouest');
  // Two ends within 45°: the simpler name first, as the BMS.
  expect(directionSpan([0, 340, 315])).toBe('Nord à Nord-Ouest');
  expect(directionSpan([270, 300])).toBe('Ouest à Ouest-Nord-Ouest');
  expect(directionSpan([180, 225])).toBe('Sud à Sud-Ouest');
  expect(directionSpan([225, 250])).toBe('Sud-Ouest à Ouest-Sud-Ouest');
  expect(directionSpan([200, 210])).toBe('Sud-Sud-Ouest');
  expect(directionSpan([])).toBeNull();
});

test('virant clockwise, revenant the other way (Guide marine, p. 14)', () => {
  expect(turnOf(350, 20)).toBe(30);
  expect(turnOf(20, 350)).toBe(-30);
  expect(turnWord(turnOf(200, 270))).toBe('virant');
  expect(turnWord(turnOf(300, 200))).toBe('revenant');
  // The mean of a wind turning through the north stays in the north.
  expect(
    Math.round(
      meanDirection([
        { deg: 350, weight: 1 },
        { deg: 10, weight: 1 },
      ]) ?? -1,
    ) % 360,
  ).toBe(0);
  expect(meanDirection([])).toBeNull();
});

test('the parts of the day of the BMS, and day against night (K2)', () => {
  expect(partWords(7)).toBe('le matin');
  expect(partWords(11)).toBe('en fin de matinée');
  expect(partWords(12)).toBe('à la mi-journée');
  expect(partWords(15)).toBe('l’après-midi');
  expect(partWords(19)).toBe('en soirée');
  expect(partWords(22)).toBe('en première partie de nuit');
  expect(partWords(1)).toBe('en deuxième partie de nuit');
  expect(partWords(5)).toBe('en fin de nuit');
  expect(halfOf(6)).toBe('jour');
  expect(halfOf(17)).toBe('jour');
  expect(halfOf(18)).toBe('nuit');
  expect(halfOf(3)).toBe('nuit');
});

test('swell and visibility by the thresholds of the Guide marine (K5, K7)', () => {
  expect(swellLength(7)).toBe('courte');
  expect(swellLength(8)).toBe('moyenne');
  expect(swellLength(12)).toBe('moyenne');
  expect(swellLength(13)).toBe('longue');
  expect(visibilityWords(10_000)).toBe('bonne');
  expect(visibilityWords(5000)).toBe('moyenne');
  expect(visibilityWords(3570)).toBe('mauvaise');
  expect(visibilityWords(500)).toBe('très mauvaise');
  expect(milesWords(3570)).toBe('1,9 mille');
  expect(milesWords(13_000)).toBe('7 milles');
});
