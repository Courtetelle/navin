import { uid } from '../../lib/format.ts';
import type { VoyagePlan, VoyageQuestion } from '../../model/voyages.ts';
import { updateVoyages } from '../../state/index.ts';

/**
 * A new question of the cruise opened, dated now.
 * @param chapter - Where: `loueur`, `courtiers` or `boat`.
 */
export function addQuestion(chapter: string): void {
  updateVoyages((voyages) => {
    voyages.questions = [
      ...(voyages.questions ?? []),
      {
        id: uid(),
        chapter,
        question: '',
        answer: '',
        at: new Date().toISOString(),
      },
    ];
  });
}

/**
 * Change a question or its answer.
 * @param id - The question.
 * @param patch - What changes.
 */
export function patchQuestion(
  id: string,
  patch: Partial<Pick<VoyageQuestion, 'question' | 'answer'>>,
): void {
  updateVoyages((voyages) => {
    const found = voyages.questions?.find((item) => item.id === id);
    if (found) Object.assign(found, patch);
  });
}

/**
 * Delete a question and its answer, at once.
 * @param id - The question.
 */
export function removeQuestion(id: string): void {
  updateVoyages((voyages) => {
    voyages.questions = (voyages.questions ?? []).filter(
      (item) => item.id !== id,
    );
  });
}

/**
 * A new itinerary project of the cruise opened.
 * @returns Its id.
 */
export function addPlan(): string {
  const id = uid();
  updateVoyages((voyages) => {
    voyages.plans = [
      ...(voyages.plans ?? []),
      {
        id,
        name: '',
        specs: '',
        distance: '',
        duration: '',
        days: '',
        comments: '',
        attention: '',
      },
    ];
  });
  return id;
}

/**
 * Change a field of an itinerary project.
 * @param id - The project.
 * @param patch - What changes.
 */
export function patchPlan(
  id: string,
  patch: Partial<Omit<VoyagePlan, 'id'>>,
): void {
  updateVoyages((voyages) => {
    const found = voyages.plans?.find((item) => item.id === id);
    if (found) Object.assign(found, patch);
  });
}

/**
 * Delete an itinerary project.
 * @param id - The project.
 */
export function removePlan(id: string): void {
  updateVoyages((voyages) => {
    voyages.plans = (voyages.plans ?? []).filter((item) => item.id !== id);
  });
}
