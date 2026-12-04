import { HelpText } from './HelpText.tsx';

/** Props of {@link EmptyList}. */
interface EmptyListProps {
  /**
   * The one sentence, in French: « Aucune fiche pour l’instant. » ; a list
   * filled from elsewhere says from where after a colon (« Aucune trace pour
   * l’instant : START en enregistre une. »).
   */
  children: string;
}

/**
 * What an empty list shows in place of its lines (docs/STYLE.md, rule F9):
 * one sentence, always visible, under the ＋ button of the list, which stays
 * where it is when the list has lines.
 * @param props - The sentence.
 * @returns The paragraph.
 */
export function EmptyList({ children }: EmptyListProps) {
  return (
    <HelpText className="empty-list" keep>
      {children}
    </HelpText>
  );
}
