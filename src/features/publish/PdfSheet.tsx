import type { ReactNode } from 'react';

import { printedAt } from './printedAt.ts';

/**
 * The page of a PDF: a table whose head and foot repeat on every printed
 * page, giving each page its margin top and bottom; the foot carries the
 * date and time of the print.
 * @param props - The content.
 * @param props.children - The content.
 * @returns The table.
 */
export function PdfSheet({ children }: { children: ReactNode }) {
  return (
    <table className="pdf-sheet">
      <thead>
        <tr>
          <td />
        </tr>
      </thead>
      <tfoot>
        <tr>
          {/* Repeated at the foot of every printed page. */}
          <td className="pdf-foot" data-no-hr="">
            {printedAt()}
          </td>
        </tr>
      </tfoot>
      <tbody>
        <tr>
          <td className="pdf-body">{children}</td>
        </tr>
      </tbody>
    </table>
  );
}
