import { fmtDotDateTime } from '../../lib/format.ts';

/**
 * The two pages of the PDF of a measure.
 * @param props - The plan and the list.
 * @param props.plan - PNG data URL of the plan, if drawn.
 * @param props.lines - Each segment, then the total.
 * @returns The pages.
 */
export function RulerSheet({
  plan,
  lines,
}: {
  plan: string | null;
  lines: readonly string[];
}) {
  const segments = lines.slice(0, -1);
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
        <p style={{ fontSize: '14pt' }}>
          <b>{lines.at(-1)}</b>
        </p>
      </section>
    </>
  );
}
