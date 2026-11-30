import { radioDesc } from '../../lib/boatDescription.ts';
import { pad, textOf } from '../../lib/format.ts';
import { fmtPos } from '../../lib/geo.ts';
import type { CrewMember, CruiseInfo } from '../../model/types.ts';

import { callsignSaid, mmsiSaid } from './nato.ts';
import type { ScriptContext, SosNature } from './sosScripts.ts';

/** What a radio message is built from. */
export interface ScriptSource {
  info: Readonly<CruiseInfo>;
  crew: readonly CrewMember[];
  position: { lat: number; lon: number; text?: unknown } | null;
  now: Date;
}

/**
 * Values of a radio message (legacy `sosContext`).
 * @param source - Boat, crew, position and time.
 * @param nature - Distress nature chosen, or `null`.
 * @returns The values inserted in the scripts.
 */
export function sosContext(
  source: ScriptSource,
  nature: SosNature | null,
): ScriptContext {
  const { info, crew, position, now } = source;
  const boat = (textOf(info.boat) || '[nom du bateau]').toUpperCase();
  // Said first, figures in brackets after (Corban, 29/11).
  const callsign = callsignSaid(info.callsign);
  const mmsi = mmsiSaid(info.mmsi);
  let onBoard = 0;
  for (const member of crew) if (member.nom) onBoard++;
  return {
    boat,
    boat3: `${boat} ${boat} ${boat}`,
    idShort: [callsign, mmsi].filter(Boolean).join('  '),
    idLine: [
      callsign ? `Call sign ${callsign}` : '',
      mmsi ? `MMSI ${mmsi}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    callsignSaid: callsign,
    mmsiSaid: mmsi,
    pos: position ? fmtPos(position) : '[position]',
    utc: `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`,
    pob: onBoard || '[nombre]',
    desc: radioDesc(info, 'en'),
    descFr: radioDesc(info, 'fr'),
    station: textOf(info.coastStation) || '[station côtière]',
    nature: nature ? nature[1] : '[nature de la détresse]',
    natureFr: nature ? nature[2] : '',
  };
}
