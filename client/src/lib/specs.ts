/**
 * Descriptions written in the app are "Label: value" lines (Fabric, Colour, Work, Includes,
 * Occasion). Split them into a details table; anything else stays as ordinary text.
 */
export interface Specs {
  rows: { label: string; value: string }[];
  text: string;
}

export function parseSpecs(description: string | null | undefined): Specs {
  const rows: Specs['rows'] = [];
  const text: string[] = [];
  for (const raw of (description ?? '').split('\n')) {
    const line = raw.trim();
    const m = /^([A-Z][A-Za-z ]{1,22}):\s*(.+)$/.exec(line);
    if (m) rows.push({ label: m[1].trim(), value: m[2].trim() });
    else if (line) text.push(line);
  }
  return { rows, text: text.join('\n') };
}
