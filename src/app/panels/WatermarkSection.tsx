import { Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';

import type { WatermarkConfig, WatermarkLineConfig } from '../../config/annotations.ts';
import type { PaneConfig, StudioConfig } from '../../config/types.ts';
import { WATERMARK_LINE_OPTIONS, WATERMARK_OPTIONS } from '../../registry/index.ts';
import { useServices, useStudio } from '../../state/context.tsx';
import type { OptionScope } from '../../state/scopes.ts';
import { OptionControl } from '../../ui/controls/OptionControl.tsx';
import { seriesNames } from './optionFilter.ts';
import { IconButton, Note } from './rows.tsx';

/** Readable on light and dark backgrounds alike, unlike the library's default black. */
const NEW_LINE_COLOR = 'rgba(120, 123, 134, 0.3)';

/** What a new watermark says: the symbol in the main pane, the series name in the others. */
function firstText(config: StudioConfig, pane: PaneConfig, index: number): string {
  if (index === 0) return 'BTCUSDT';
  const series = config.series.find((item) => item.paneId === pane.id);
  return series ? (seriesNames(config).get(series.id) ?? series.type) : 'BTCUSDT';
}

/** The Watermark section: a text watermark per pane (`createTextWatermark`). */
export function WatermarkSection() {
  const config = useStudio((state) => state.config);
  const panes = config.panes.filter((pane) =>
    config.series.some((series) => series.paneId === pane.id),
  );
  if (panes.length === 0) return <Note>Add a series to put a watermark on its pane.</Note>;
  return panes.map((pane) => {
    const index = config.panes.indexOf(pane);
    return (
      <PaneWatermark
        key={pane.id}
        pane={pane}
        title={`Pane ${String(index + 1)}`}
        text={firstText(config, pane, index)}
      />
    );
  });
}

function PaneWatermark(props: { pane: PaneConfig; title: string; text: string }) {
  const { pane, title, text } = props;
  const { studio } = useServices();
  const scope = useMemo<OptionScope>(() => ({ kind: 'watermark', paneId: pane.id }), [pane.id]);
  const actions = studio.getState();
  const watermark = pane.watermark;
  const lines = (watermark?.lines ?? []) as WatermarkLineConfig[];
  const set = (next: WatermarkConfig | undefined) => {
    actions.setWatermark(pane.id, next);
  };

  return (
    <section aria-label={`${title} watermark`} data-pane-id={pane.id}>
      <div
        className="flex h-8 items-center gap-0.5 pt-1"
        data-code-tag={`panes.${pane.id}.watermark`}
      >
        <h4 className="flex-1 pl-3 text-[11px] font-medium tracking-wide text-app-muted uppercase">
          {title}
        </h4>
        {watermark ? (
          <IconButton
            label={`Remove the watermark of ${title.toLowerCase()}`}
            onClick={() => {
              set(undefined);
            }}
          >
            <Trash2 className="size-3.5" aria-hidden />
          </IconButton>
        ) : (
          <IconButton
            label={`Add a watermark to ${title.toLowerCase()}`}
            onClick={() => {
              set({ lines: [{ text, color: NEW_LINE_COLOR }] });
            }}
          >
            <Plus className="size-3.5" aria-hidden />
          </IconButton>
        )}
      </div>
      {!watermark && <Note>No watermark.</Note>}
      {watermark && (
        <>
          {WATERMARK_OPTIONS.map((meta) => (
            <OptionControl key={meta.path} meta={meta} scope={scope} />
          ))}
          {lines.map((_, index) => (
            <WatermarkLine
              // Lines have no ids: the code and the config know them by their place.
              key={index}
              paneId={pane.id}
              index={index}
              onRemove={() => {
                set({ ...watermark, lines: lines.filter((__, other) => other !== index) });
              }}
            />
          ))}
          <div className="flex h-8 items-center pl-3">
            <button
              type="button"
              onClick={() => {
                set({ ...watermark, lines: [...lines, { text: 'Text', color: NEW_LINE_COLOR }] });
              }}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] text-app-muted hover:bg-app-subtle hover:text-app-text"
            >
              <Plus className="size-3.5" aria-hidden /> Add line
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function WatermarkLine(props: { paneId: string; index: number; onRemove: () => void }) {
  const { paneId, index, onRemove } = props;
  const scope = useMemo<OptionScope>(
    () => ({ kind: 'watermarkLine', paneId, index }),
    [paneId, index],
  );
  const name = `Line ${String(index + 1)}`;
  return (
    <div role="group" aria-label={name}>
      <div
        className="flex h-8 items-center gap-0.5 pl-3"
        data-code-tag={`panes.${paneId}.watermark.lines.${String(index)}`}
      >
        <span className="flex-1 text-[12.5px] font-medium">{name}</span>
        <IconButton label={`Remove ${name.toLowerCase()}`} onClick={onRemove}>
          <Trash2 className="size-3.5" aria-hidden />
        </IconButton>
      </div>
      <div className="pl-3">
        {WATERMARK_LINE_OPTIONS.map((meta) => (
          <OptionControl key={meta.path} meta={meta} scope={scope} />
        ))}
      </div>
    </div>
  );
}
