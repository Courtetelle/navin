/*
 * One order for every list of people (rule B8 of docs/STYLE.md, lot 4): the
 * one chosen by the sort button of Équipiers·ères or of the crew pick, A→Z by
 * first name, A→Z by last name, or the most often aboard first.
 */

import type { Member } from '../../model/types.ts';
import { memberName } from '../../state/index.ts';
import { membersByNav } from '../boats/index.ts';
import { inMenuOrder, sortOf } from '../data/dataOrder.ts';

/**
 * A name with the last name first.
 * @param member - The card.
 * @returns « Nom Prénom ».
 */
export function familyName(member: Pick<Member, 'prenom' | 'nom'>): string {
  return [member.nom, member.prenom].filter(Boolean).join(' ');
}

/**
 * The cards in the order chosen for the people.
 * @returns The members sorted.
 */
export function membersInOrder(): Member[] {
  const family = sortOf('people') === 'family';
  return inMenuOrder(
    'people',
    membersByNav(),
    (member) => member.id,
    (member) => (family ? familyName(member) : memberName(member)),
  );
}
