import { beforeEach, describe, expect, it } from 'vitest';

import { createMemoryStorage } from '../../../storage/memoryStorage.ts';
import { setStorageBackend } from '../../../storage/store.ts';
import { routingPrefs, saveRoutingPrefs } from '../routingRun.ts';
import { LAKE_MODEL, ROUTING_MODELS } from '../routingWeather.ts';

describe('the weather model of the routings', () => {
  beforeEach(() => {
    setStorageBackend(createMemoryStorage({}));
  });

  it('offers the models of MétéoSuisse', () => {
    const ids = ROUTING_MODELS.map((model) => model.id);
    expect(ids).toContain('meteoswiss_icon_ch1');
    expect(ids).toContain('meteoswiss_icon_ch2');
    expect(ids).toContain(LAKE_MODEL);
  });

  it('takes MétéoSuisse on a lake, the best model at sea', () => {
    expect(routingPrefs(true).model).toBe(LAKE_MODEL);
    expect(routingPrefs(false).model).toBe('best_match');
  });

  it('keeps the model of the lakes apart from the one of the sea', () => {
    saveRoutingPrefs({ ...routingPrefs(false), model: 'gfs_seamless' }, false);
    saveRoutingPrefs(
      { ...routingPrefs(true), model: 'meteoswiss_icon_ch1', motorKn: 7 },
      true,
    );
    expect(routingPrefs(true).model).toBe('meteoswiss_icon_ch1');
    expect(routingPrefs(false).model).toBe('gfs_seamless');
    expect(routingPrefs(false).motorKn).toBe(7);
    saveRoutingPrefs({ ...routingPrefs(false), model: 'icon_seamless' }, false);
    expect(routingPrefs(true).model).toBe('meteoswiss_icon_ch1');
  });
});
