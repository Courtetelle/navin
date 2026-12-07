/* eslint-disable camelcase -- the names of the file of Open-Meteo */
import { expect, test } from 'vitest';

import { modelOfSource, parseModelRun } from '../bulletinFoot.ts';

test('the model of a forecast, and its last run in the file of Open-Meteo', () => {
  expect(modelOfSource('MeteoSwiss ICON-CH2 (via Open-Meteo)')).toBe(
    'meteoswiss_icon_ch2',
  );
  expect(modelOfSource('ECMWF IFS 0,25° (via Open-Meteo)')).toBe(
    'ecmwf_ifs025',
  );
  expect(
    parseModelRun({
      last_run_initialisation_time: 1_796_580_000,
      last_run_availability_time: 1_796_606_620,
    }),
  ).toStrictEqual({ init: 1_796_580_000_000, available: 1_796_606_620_000 });
  expect(parseModelRun({ last_run_initialisation_time: 'x' })).toBeNull();
  expect(parseModelRun(null)).toBeNull();
});
