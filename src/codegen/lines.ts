/** One line of generated code, tagged with the option paths it shows (for highlighting). */
export interface CodeLine {
  text: string;
  paths: readonly string[];
}

/** Prettier's default; generated code is printed so that Prettier would leave it unchanged. */
export const PRINT_WIDTH = 80;

/**
 * Collects indented lines. `baseIndent` is how far the code will be indented in its final file
 * (e.g. 6 spaces inside an HTML <script>), so width checks match what Prettier would measure.
 */
export class CodeWriter {
  private readonly lines: CodeLine[] = [];
  private readonly baseIndent: number;
  private depth = 0;

  constructor(baseIndent = 0) {
    this.baseIndent = baseIndent;
  }

  line(text = '', paths: readonly string[] = []): void {
    this.lines.push({ text: text === '' ? '' : '  '.repeat(this.depth) + text, paths });
  }

  indented(write: () => void): void {
    this.depth += 1;
    write();
    this.depth -= 1;
  }

  /** Whether `text` fits on one line at the current depth. */
  fits(text: string): boolean {
    return this.baseIndent + this.depth * 2 + text.length <= PRINT_WIDTH;
  }

  append(lines: readonly CodeLine[]): void {
    for (const line of lines) {
      this.lines.push({
        text: line.text === '' ? '' : '  '.repeat(this.depth) + line.text,
        paths: line.paths,
      });
    }
  }

  toLines(): CodeLine[] {
    return [...this.lines];
  }
}

export function linesToText(lines: readonly CodeLine[]): string {
  return `${lines.map((line) => line.text).join('\n')}\n`;
}
