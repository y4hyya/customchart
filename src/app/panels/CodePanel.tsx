import { Check, Copy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { generate } from '../../codegen/index.ts';
import { useStudio } from '../../state/context.tsx';

export function CodePanel() {
  const config = useStudio((state) => state.config);
  const file = useMemo(() => generate(config, 'html').files[0], [config]);

  return (
    <section
      aria-label="Code"
      className="flex min-h-0 min-w-0 flex-col border-l border-app-border bg-app-panel"
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-app-border px-2">
        <div role="tablist" aria-label="Code format" className="flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected="true"
            className="rounded px-2.5 py-1 text-xs font-medium text-app-text ring-1 ring-app-border"
          >
            HTML
          </button>
        </div>
        {file && <CopyButton text={file.content} />}
      </div>
      <pre
        role="tabpanel"
        aria-label="index.html"
        className="code-lines min-h-0 flex-1 overflow-auto bg-app-subtle py-3 pr-4 font-mono text-[12px] leading-5"
      >
        <code>
          {file?.lines.map((line, index) => (
            <span key={index} className="code-line">
              {line.text}
            </span>
          ))}
        </code>
      </pre>
    </section>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 1500);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
        });
      }}
      className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-app-muted hover:bg-app-subtle hover:text-app-text"
    >
      {copied ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
