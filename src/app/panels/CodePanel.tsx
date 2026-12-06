import { Check, ChevronDown, Copy, Download, SquareArrowOutUpRight } from 'lucide-react';
import { DropdownMenu, Tabs } from 'radix-ui';
import { useEffect, useState } from 'react';

import {
  CODEGEN_TARGETS,
  generateCodePen,
  generateProject,
  isProjectTarget,
  PROJECT_NAME,
  projectMainFile,
  TARGET_INFO,
  type CodegenTarget,
  type GeneratedFile,
} from '../../codegen/index.ts';
import { useServices } from '../../state/context.tsx';
import { CodeSettings } from '../code/CodeSettings.tsx';
import { CodeView } from '../code/CodeView.tsx';
import { currentCodegen, useCurrentCode } from '../code/currentCode.ts';
import {
  downloadFile,
  downloadProject,
  openInCodePen,
  openInStackBlitz,
} from '../code/exporters.ts';
import { PANEL_IDS } from './layout.ts';

const PROJECT_TITLE = 'BTCUSDT chart';

export function CodePanel({ hidden = false }: { hidden?: boolean }) {
  const { codegen } = useServices();
  const { target, settings, file } = useCurrentCode();

  return (
    <section
      id={PANEL_IDS.code}
      hidden={hidden}
      aria-label="Code"
      className="flex min-h-0 min-w-0 flex-col border-l border-app-border bg-app-panel"
    >
      <Tabs.Root
        value={target}
        onValueChange={(value) => {
          codegen.getState().setTarget(value as CodegenTarget);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-app-border px-2">
          <Tabs.List aria-label="Code format" className="flex gap-0.5">
            {CODEGEN_TARGETS.map((item) => (
              <Tabs.Trigger
                key={item}
                value={item}
                className="rounded px-2.5 py-1 text-xs font-medium text-app-muted hover:text-app-text data-[state=active]:text-app-text data-[state=active]:ring-1 data-[state=active]:ring-app-border"
              >
                {TARGET_INFO[item].label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          {file && (
            <div className="flex items-center gap-0.5">
              <CopyButton text={file.content} />
              <DownloadMenu target={target} file={file} />
              {target !== 'json' && <OpenMenu target={target} file={file} />}
              <CodeSettings fileSize={file.content.length} />
            </div>
          )}
        </div>
        <Tabs.Content
          value={target}
          className="flex min-h-0 flex-1 flex-col focus-visible:outline-none"
        >
          {file && <CodeView file={file} view={`${target} ${JSON.stringify(settings)}`} />}
        </Tabs.Content>
      </Tabs.Root>
    </section>
  );
}

const BUTTON =
  'flex items-center gap-1 rounded px-2 py-1 text-xs font-medium whitespace-nowrap text-app-muted hover:bg-app-subtle hover:text-app-text data-[state=open]:bg-app-subtle data-[state=open]:text-app-text';
/** Icon buttons with a menu: the label is in aria-label and the tooltip. */
const MENU_BUTTON =
  'flex items-center gap-0.5 rounded px-1.5 py-1.5 text-app-muted hover:bg-app-subtle hover:text-app-text data-[state=open]:bg-app-subtle data-[state=open]:text-app-text';
const MENU_CONTENT =
  'z-50 min-w-52 rounded-md border border-app-border bg-app-panel p-1 text-[13px] text-app-text shadow-lg';
const MENU_ITEM =
  'flex cursor-default flex-col rounded px-2 py-1.5 outline-none select-none data-[highlighted]:bg-app-subtle';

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
      className={BUTTON}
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

function MenuItem(props: { label: string; detail: string; onSelect: () => void }) {
  return (
    <DropdownMenu.Item className={MENU_ITEM} onSelect={props.onSelect}>
      <span>{props.label}</span>
      <span className="text-[11.5px] text-app-muted">{props.detail}</span>
    </DropdownMenu.Item>
  );
}

function DownloadMenu({ target, file }: { target: CodegenTarget; file: GeneratedFile }) {
  const services = useServices();
  const downloadSingle = () => {
    downloadFile(file.name, file.language, file.content);
  };
  if (!isProjectTarget(target)) {
    return (
      <button
        type="button"
        onClick={downloadSingle}
        aria-label={`Download ${file.name}`}
        title={`Download ${file.name}`}
        className={MENU_BUTTON}
      >
        <Download className="size-4" aria-hidden />
      </button>
    );
  }
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label="Download" title="Download" className={MENU_BUTTON}>
        <Download className="size-4" aria-hidden />
        <ChevronDown className="size-3" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={MENU_CONTENT}>
          <MenuItem label={file.name} detail="This file only" onSelect={downloadSingle} />
          <MenuItem
            label={`${PROJECT_NAME}.zip`}
            detail="A Vite project: npm install, npm run dev"
            onSelect={() => {
              const { settings, options } = currentCodegen(services);
              const config = services.studio.getState().config;
              void downloadProject(
                PROJECT_NAME,
                generateProject(config, target, settings, options),
              );
            }}
          />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function OpenMenu({ target, file }: { target: CodegenTarget; file: GeneratedFile }) {
  const services = useServices();
  const openStackBlitz = () => {
    const { settings, options } = currentCodegen(services);
    const config = services.studio.getState().config;
    if (isProjectTarget(target)) {
      void openInStackBlitz({
        title: PROJECT_TITLE,
        template: 'node',
        files: generateProject(config, target, settings, options),
        openFile: projectMainFile(target),
      });
    } else {
      void openInStackBlitz({
        title: PROJECT_TITLE,
        template: 'html',
        files: [{ path: 'index.html', content: file.content }],
        openFile: 'index.html',
      });
    }
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Open in"
        title={target === 'html' ? 'Open in StackBlitz or CodePen' : 'Open in StackBlitz'}
        className={MENU_BUTTON}
      >
        <SquareArrowOutUpRight className="size-4" aria-hidden />
        <ChevronDown className="size-3" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className={MENU_CONTENT}>
          <MenuItem
            label="StackBlitz"
            detail={isProjectTarget(target) ? 'Runs the Vite project' : 'Runs the page'}
            onSelect={openStackBlitz}
          />
          {target === 'html' && (
            <MenuItem
              label="CodePen"
              detail="HTML, CSS and JS panes"
              onSelect={() => {
                const { settings, options } = currentCodegen(services);
                openInCodePen(
                  generateCodePen(services.studio.getState().config, settings, options),
                );
              }}
            />
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
