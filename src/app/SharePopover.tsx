import { Check, Copy, Link2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useMemo, useRef, useState } from 'react';

import { configForLink, MAX_LINK_LENGTH, shareHash } from '../config/shareLink.ts';
import { pinnedEndTime, sourceKey } from '../data/binance.ts';
import { useData, useServices, useStudio } from '../state/context.tsx';
import { ToggleControl } from '../ui/controls/ToggleControl.tsx';

/** The header's Share button: a link that holds the whole chart. */
export function ShareButton() {
  return (
    <Popover.Root>
      <Popover.Trigger className="flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-app-muted hover:bg-app-subtle hover:text-app-text data-[state=open]:bg-app-subtle data-[state=open]:text-app-text">
        <Link2 className="size-3.5" aria-hidden />
        Share
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          aria-label="Share this chart"
          className="z-50 w-[380px] rounded-md border border-app-border bg-app-panel p-3 text-[13px] text-app-text shadow-lg"
        >
          <ShareLink />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ShareLink() {
  const { ui } = useServices();
  const config = useStudio((state) => state.config);
  const entries = useData((state) => state.entries);
  const [pin, setPin] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const linkId = useId();
  const pinId = useId();

  const shared = useMemo(
    () =>
      configForLink(config, pin, (source) => {
        const entry = entries[sourceKey(source)];
        const last = entry?.status === 'ready' ? entry.result.candles.at(-1) : undefined;
        return last ? pinnedEndTime(last.time, source.interval) : undefined;
      }),
    [config, pin, entries],
  );
  const url = `${window.location.origin}${window.location.pathname}${shareHash(shared)}`;
  const copied = copiedUrl === url;
  const loading =
    pin &&
    Object.values(shared.dataSources).some(
      (source) => source.kind === 'binance' && source.endTime === undefined,
    );

  const copy = () => {
    input.current?.select();
    navigator.clipboard.writeText(url).then(
      () => {
        setCopiedUrl(url);
      },
      () => {
        ui.getState().notify({
          tone: 'error',
          title: "The link couldn't be copied",
          details: ['Select it and copy it yourself.'],
        });
      },
    );
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1">
        <label htmlFor={linkId} className="text-[12px] font-medium text-app-muted">
          Link to this chart
        </label>
        <div className="flex gap-1.5">
          <input
            ref={input}
            id={linkId}
            readOnly
            value={url}
            onFocus={(event) => {
              event.target.select();
            }}
            className="h-8 min-w-0 flex-1 rounded border border-app-border bg-app-subtle px-2 font-mono text-[11.5px] text-app-text outline-none focus:border-app-accent"
          />
          <button
            type="button"
            onClick={copy}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded bg-app-accent px-2.5 text-[12.5px] font-medium text-white hover:opacity-90"
          >
            {copied ? (
              <Check className="size-3.5" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <label htmlFor={pinId} className="font-medium">
            Same candles
          </label>
          <p className="text-[12px] leading-snug text-app-muted">
            {pin
              ? 'Shows the candles you see now, so markers stay in place.'
              : 'Shows the latest candles whenever the link is opened.'}
          </p>
        </div>
        <ToggleControl id={pinId} value={pin} onChange={setPin} />
      </div>
      {loading && (
        <p className="text-[12px] text-amber-700 dark:text-amber-400">
          The candles are still loading, so for now the link shows the latest ones.
        </p>
      )}
      {url.length > MAX_LINK_LENGTH && (
        <p className="text-[12px] text-amber-700 dark:text-amber-400">
          This link is {url.length.toLocaleString('en-US')} characters long, and some apps cut links
          over {MAX_LINK_LENGTH.toLocaleString('en-US')}. Save a config file instead (Presets, Saved
          charts).
        </p>
      )}
      <p className="text-[12px] text-app-muted">
        The whole chart is in the link; nothing is uploaded. Opening it shows the chart and its
        code.
      </p>
    </div>
  );
}
