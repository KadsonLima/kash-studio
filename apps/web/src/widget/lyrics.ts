/** the position arrives 4x a second, so a line turns a moment early instead of a moment late */
const LEAD = 0.2;
export const currentLine = (lines: [number, string][], position: number, offset: number) => lines.findLastIndex(([t]) => t + offset <= position + LEAD);
