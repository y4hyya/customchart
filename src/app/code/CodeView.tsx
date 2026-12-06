import { memo, useEffect, useLayoutEffect, useMemo, useRef, type MouseEvent } from 'react';

import type { GeneratedFile } from '../../codegen/index.ts';
import type { CodeLine } from '../../codegen/lines.ts';
import { lineShows } from '../../state/codeTags.ts';
import { useServices } from '../../state/context.tsx';
import type { Hover } from '../../state/uiStore.ts';
import type { Token } from './highlight.ts';
import { changedLines } from './lineDiff.ts';
import { useHighlighter } from './useHighlighter.ts';

/**
 * More changed lines than this is a loaded config or new data rather than an edit, so nothing
 * flashes. (Adding volume, the biggest single edit, changes about 30 lines.)
 */
const MAX_FLASH_LINES = 40;
const FLASH_MS = 1400;
/** Hovering a control scrolls the code to its lines after this pause, so passing by doesn't. */
const HOVER_SCROLL_DELAY_MS = 150;

/** Tags that have a control to go to (not `codegen.*` or `libVersion`, which are settings). */
function controlTags(line: CodeLine | undefined): string[] {
  return (line?.paths ?? []).filter((tag) => /^(chart|series|panes|dataSources)\./.test(tag));
}

interface CodeViewProps {
  file: GeneratedFile;
  /** Changes when the panel shows another target or other settings; then nothing flashes. */
  view: string;
}

/**
 * The generated file with line numbers and highlighting. Lines that an edit changes flash. Hovering
 * a control highlights its lines here, hovering a line highlights its control, and clicking a line
 * shows its control.
 */
export function CodeView({ file, view }: CodeViewProps) {
  const { ui } = useServices();
  const tokenize = useHighlighter();
  const tokens = useMemo(
    () => tokenize?.(file.content, file.language),
    [tokenize, file.content, file.language],
  );
  const scroller = useRef<HTMLPreElement>(null);
  const shown = useRef<{ view: string; texts: string[] } | null>(null);
  const lines = useRef<readonly CodeLine[]>(file.lines);

  useLayoutEffect(() => {
    lines.current = file.lines;
    const element = scroller.current;
    if (!element) return;
    // Lines are keyed by index, so a highlight from before may now sit on another line.
    applyHover(element, file.lines, ui.getState().hover);

    const texts = file.lines.map((line) => line.text);
    const previous = shown.current;
    shown.current = { view, texts };
    if (previous?.view !== view) return;
    const changed = changedLines(previous.texts, texts);
    if (changed.length === 0 || changed.length > MAX_FLASH_LINES) return;
    flash(element, changed);
  }, [file, view, ui]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = ui.subscribe((state, previous) => {
      if (state.hover === previous.hover) return;
      const element = scroller.current;
      if (!element) return;
      const first = applyHover(element, lines.current, state.hover);
      clearTimeout(timer);
      if (first && state.hover?.from === 'controls') {
        timer = setTimeout(() => {
          scrollToLine(element, first, 'smooth');
        }, HOVER_SCROLL_DELAY_MS);
      }
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [ui]);

  const lineAt = (event: MouseEvent) => {
    const element = (event.target as Element).closest<HTMLElement>('[data-line]');
    return element ? file.lines[Number(element.dataset.line)] : undefined;
  };

  return (
    <pre
      ref={scroller}
      className="code-lines min-h-0 flex-1 overflow-auto bg-app-subtle py-3 pr-4 font-mono text-[12px] leading-5"
      onMouseOver={(event) => {
        const tags = controlTags(lineAt(event));
        const { hover, setHover } = ui.getState();
        if (tags.length > 0) setHover({ tags, from: 'code' });
        else if (hover?.from === 'code') setHover(null);
      }}
      onMouseLeave={() => {
        const { hover, setHover } = ui.getState();
        if (hover?.from === 'code') setHover(null);
      }}
      onClick={(event) => {
        // Selecting code to copy it is not a click on a line.
        if (window.getSelection()?.toString()) return;
        const tags = controlTags(lineAt(event));
        const tag = tags.reduce<string | undefined>(
          (longest, item) => (longest && longest.length >= item.length ? longest : item),
          undefined,
        );
        if (tag) ui.getState().revealControl(tag);
      }}
    >
      <code>
        {file.lines.map((line, index) => (
          <LineView
            key={index}
            index={index}
            text={line.text}
            tokens={tokens?.[index]}
            linked={controlTags(line).length > 0}
          />
        ))}
      </code>
    </pre>
  );
}

interface LineViewProps {
  index: number;
  text: string;
  /** Undefined until the highlighter has loaded. */
  tokens: Token[] | undefined;
  /** Whether the line shows an option that has a control (it can be clicked). */
  linked: boolean;
}

const LineView = memo(
  function LineView({ index, text, tokens, linked }: LineViewProps) {
    return (
      <span className={linked ? 'code-line code-linked' : 'code-line'} data-line={index}>
        {tokens
          ? tokens.map((token, position) =>
              token.empty ? null : (
                <span key={position} className={`token ${token.types.join(' ')}`}>
                  {token.content}
                </span>
              ),
            )
          : text}
      </span>
    );
  },
  // A line's tokens follow from its text, except in rare multi-line constructs.
  (previous, next) =>
    previous.index === next.index &&
    previous.text === next.text &&
    previous.linked === next.linked &&
    (previous.tokens === undefined) === (next.tokens === undefined),
);

/** Marks the lines that show a hovered option; returns the first one. */
function applyHover(
  root: HTMLElement,
  lines: readonly CodeLine[],
  hover: Hover | null,
): HTMLElement | null {
  let first: HTMLElement | null = null;
  for (const element of root.querySelectorAll<HTMLElement>('[data-line]')) {
    const paths = lines[Number(element.dataset.line)]?.paths ?? [];
    const on =
      hover !== null && paths.some((path) => hover.tags.some((tag) => lineShows(path, tag)));
    element.classList.toggle('code-hover', on);
    if (on) first ??= element;
  }
  return first;
}

function flash(root: HTMLElement, indices: readonly number[]): void {
  const color = getComputedStyle(root).getPropertyValue('--code-flash').trim();
  const elements = root.querySelectorAll<HTMLElement>('[data-line]');
  for (const index of indices) {
    elements[index]?.animate([{ backgroundColor: color }, { backgroundColor: 'transparent' }], {
      duration: FLASH_MS,
      easing: 'ease-out',
    });
  }
  const first = indices[0] === undefined ? undefined : elements[indices[0]];
  if (first) scrollToLine(root, first, 'auto');
}

/** Scrolls the code (only the code, never the page) so the line is in view, if it isn't. */
function scrollToLine(root: HTMLElement, line: HTMLElement, behavior: ScrollBehavior): void {
  const view = root.getBoundingClientRect();
  const box = line.getBoundingClientRect();
  if (box.top >= view.top && box.bottom <= view.bottom) return;
  root.scrollBy({ top: box.top - view.top - view.height / 3, behavior });
}
