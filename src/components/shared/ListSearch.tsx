import { useTr } from '../../i18n/useTr.ts';

import { LONG_LIST } from './listSearch.ts';

/** Props of {@link ListSearch}. */
interface ListSearchProps {
  /** `id` of the field. */
  id: string;
  /** How many lines the list has, the search left out. */
  count: number;
  /** What is typed. */
  value: string;
  /** Called with what is typed. */
  onChange: (value: string) => void;
}

/**
 * The magnifier of a long list (docs/STYLE.md, rule F10): a search field at
 * the top of the list, from {@link LONG_LIST} lines on; the magnifier of the
 * side buttons still searches the whole app (H6).
 * @param props - The field, the size of the list, what is typed.
 * @returns The field, or nothing for a short list.
 */
export function ListSearch({ id, count, value, onChange }: ListSearchProps) {
  const tr = useTr();
  if (count < LONG_LIST && value === '') return null;
  return (
    <div className="list-search">
      <input
        className="text"
        id={id}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={tr('Rechercher dans la liste')}
        placeholder={tr.placeholder('🔍 Rechercher dans la liste')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
