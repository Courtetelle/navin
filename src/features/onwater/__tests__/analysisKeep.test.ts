import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { keepAnalysis } from '../analysisKeep.ts';

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('keeps every file of a version once, for the layers off the network (H6)', async () => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(url);
    return Promise.resolve(
      new Response(
        url.endsWith('files.json')
          ? JSON.stringify(['index.html', 'cartes.json', 'fig/a.webp', '../x'])
          : '',
      ),
    );
  });
  await keepAnalysis('rolle/202612071846/index.html');
  expect(asked.map((url) => url.replace(/^.*analyse\/v\//u, ''))).toStrictEqual(
    [
      'rolle/202612071846/files.json',
      'rolle/202612071846/index.html',
      'rolle/202612071846/cartes.json',
      'rolle/202612071846/fig/a.webp',
    ],
  );
  // Kept: not fetched again.
  await keepAnalysis('rolle/202612071846/index.html');
  expect(asked).toHaveLength(4);
});

test('off the network: nothing kept, tried again later', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  await keepAnalysis('rolle/1/index.html');
  let asked = 0;
  vi.stubGlobal('fetch', () => {
    asked += 1;
    return Promise.resolve(new Response('[]'));
  });
  await keepAnalysis('rolle/1/index.html');
  expect(asked).toBe(1);
});
