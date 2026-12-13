import { expect, test } from 'vitest';

import { TWICE_MS, makeTwoFaces } from '../twoFaces.ts';

test('two touches within 2 s turn the button, the second acting on the new face (G13, G14)', () => {
  const seen: string[] = [];
  const faces = makeTwoFaces('route', 'routing', {
    onSet: (face) => seen.push(face),
  });
  expect(faces.face.value).toBe('route');
  expect(faces.touch('route', 0)).toBe('route');
  expect(faces.touch('route', TWICE_MS)).toBe('routing');
  expect(faces.face.value).toBe('routing');
  // The touch that turned it does not count: the next is a first touch.
  expect(faces.touch('routing', TWICE_MS + 100)).toBe('routing');
  expect(faces.touch('routing', TWICE_MS + 200)).toBe('route');
  expect(seen).toStrictEqual(['routing', 'route']);
});

test('touches more than 2 s apart, or forgotten, keep the face', () => {
  const faces = makeTwoFaces('route', 'routing');
  expect(faces.touch('route', 0)).toBe('route');
  expect(faces.touch('route', TWICE_MS + 1)).toBe('route');
  faces.forget();
  expect(faces.touch('route', TWICE_MS + 2)).toBe('route');
  expect(faces.face.value).toBe('route');
});

test('a button with one face only keeps it', () => {
  const faces = makeTwoFaces('gps', 'navin', { active: () => false });
  expect(faces.touch('gps', 0)).toBe('gps');
  expect(faces.touch('gps', 10)).toBe('gps');
  expect(faces.face.value).toBe('gps');
});
