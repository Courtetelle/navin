import { useState } from 'react';

import { Button } from '../../components/shared/Button.tsx';
import { useTr } from '../../i18n/useTr.ts';
import { buzz } from '../../lib/dom.ts';
import { useOnline } from '../../lib/useOnline.ts';
import { toast } from '../../state/index.ts';

/** The free AIs a request can open in, with its text when they take it. */
const AIS: ReadonlyArray<readonly [string, (text: string) => string]> = [
  ['ChatGPT', (text) => `https://chatgpt.com/?q=${encodeURIComponent(text)}`],
  ['Claude', (text) => `https://claude.ai/new?q=${encodeURIComponent(text)}`],
  [
    'Le Chat (Mistral)',
    (text) => `https://chat.mistral.ai/chat?q=${encodeURIComponent(text)}`,
  ],
  ['Gemini', () => 'https://gemini.google.com/app'],
];

/** One request: its button and its text. */
export interface AiChoice {
  key: string;
  label: string;
  text: string;
}

/**
 * The one way NavIn joins an AI (Q6 a, « Copier la demande »): each button
 * copies its request and shows the AIs it opens in, the text already in
 * them (Gemini: pasted by hand), and the request itself. The answer stays in
 * the AI. Off the network, the buttons are greyed with the reason (F6).
 * @param props - The requests.
 * @param props.choices - The buttons and their texts.
 * @param props.how - What to do once copied.
 * @returns The buttons and the box of the request chosen.
 */
export function AiPrompt({
  choices,
  how,
}: {
  choices: readonly AiChoice[];
  how: string;
}) {
  const tr = useTr();
  const online = useOnline();
  const [open, setOpen] = useState<string | null>(null);
  const shown = online
    ? (choices.find((choice) => choice.key === open) ?? null)
    : null;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Demande copiée');
    } catch {
      toast('Copie impossible : sélectionnez le texte');
    }
  };
  return (
    <>
      {choices.map((choice) => (
        <Button
          key={choice.key}
          className={shown?.key === choice.key ? 'btn on' : 'btn'}
          aria-pressed={shown?.key === choice.key}
          disabled={!online}
          data-ai-use={choice.key}
          onClick={() => {
            buzz();
            if (shown?.key === choice.key) {
              setOpen(null);
              return;
            }
            setOpen(choice.key);
            void copy(choice.text);
          }}
        >
          {tr(choice.label)}
        </Button>
      ))}
      {online ? null : (
        <p className="keep-help ai-offline" data-ai-offline>
          {tr('Hors réseau : aucune IA ne peut être jointe.')}
        </p>
      )}
      {shown ? (
        <div className="ai-prompt" data-ai-box={shown.key}>
          <p className="bd-how">{tr(how)}</p>
          <div className="gng-actions">
            {AIS.map(([name, url]) => (
              <a
                key={name}
                className="btn"
                href={url(shown.text)}
                target="_blank"
                rel="noreferrer"
              >
                {name}
              </a>
            ))}
            {typeof navigator.share === 'function' ? (
              <Button
                className="btn"
                onClick={() => {
                  void navigator
                    .share({ text: shown.text })
                    .catch(() => undefined);
                }}
              >
                {tr('Autre app…')}
              </Button>
            ) : null}
          </div>
          <textarea
            className="text ai-prompt-text"
            readOnly
            value={shown.text}
            rows={8}
            aria-label={tr('La demande')}
          />
        </div>
      ) : null}
    </>
  );
}
