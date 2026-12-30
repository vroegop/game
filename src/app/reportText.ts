export const REPORT_KINDS = {
  broken: 'Broken',
  unclear: 'Unclear',
  idea: 'Idea',
} as const;
export type ReportKind = keyof typeof REPORT_KINDS;

/** "Android 15, CPH2609" from what a browser says about itself. The whole text when it has another form. */
export function deviceOf(userAgent: string): string {
  const android = /\((?:Linux; )?(Android [\d.]+)(?:; ([^;)]+?))?(?: Build\/[^;)]*)?(?:; wv)?\)/.exec(
    userAgent,
  );
  if (android) return android[2] ? `${android[1]}, ${android[2]}` : android[1]!;
  return /\(([^)]+)\)/.exec(userAgent)?.[1] ?? userAgent;
}
/** The version of the browser, or of the part of Android that shows the game. */
export const browserOf = (userAgent: string) =>
  /(?:Edg|Firefox|Chrome|Version)\/\d+/.exec(userAgent)?.[0].replace('/', ' ') ?? 'unknown browser';

export const reportText = (kind: ReportKind, words: string, details: readonly string[]) =>
  [`Campfire Isles: ${REPORT_KINDS[kind].toLowerCase()}`, '', words.trim(), '', ...details].join('\n');
