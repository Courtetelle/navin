import { fmtDotDateTime } from '../../lib/format.ts';

/**
 * The two pages of the PDF of a measure.
 * @param props - The plan and the list.
 * @param props.plan - PNG data URL of the plan, if drawn.
 * @param props.segments - Each segment.
 * @param props.totals - The total, then the couple straight to the end.
 * @returns The pages.
 */
export function RulerSheet({
  plan,
  segments,
  totals,
}: {
  plan: string | null;
  segments: readonly string[];
  totals: readonly string[];
}) {
  return (
    <>
      <section className="ruler-print-page">
        <h1>{`Compas · ${segments.length} segments`}</h1>
        <p>{`Mesure du ${fmtDotDateTime(new Date())}`}</p>
        {plan ? (
          <img src={plan} alt="" style={{ width: '100%' }} />
        ) : (
          <p>Plan non dessiné (pas de réseau).</p>
        )}
      </section>
      <section className="ruler-print-page" style={{ breakBefore: 'page' }}>
        <h2>Segments</h2>
        <ul style={{ fontSize: '14pt', lineHeight: 1.6 }}>
          {segments.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {totals.map((line) => (
          <p key={line} style={{ fontSize: '14pt', margin: '4pt 0' }}>
            <b>{line}</b>
          </p>
        ))}
      </section>
    </>
  );
}
