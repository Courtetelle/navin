const two = (value: number): string => String(value).padStart(2, '0');

/**
 * When the document is printed, « 30.11.26 · 17:55 », in the foot of every
 * page instead of the web address the browser put there (Corban, 30/11).
 * @param now - The time.
 * @returns The text.
 */
export function printedAt(now = new Date()): string {
  return `Imprimé le ${two(now.getDate())}.${two(now.getMonth() + 1)}.${two(now.getFullYear() % 100)} · ${two(now.getHours())}:${two(now.getMinutes())}`;
}
