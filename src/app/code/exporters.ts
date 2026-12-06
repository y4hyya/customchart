import type { CodeLanguage, CodePenPayload, ProjectFile } from '../../codegen/index.ts';

const MIME: Record<CodeLanguage, string> = {
  html: 'text/html',
  js: 'text/javascript',
  ts: 'text/plain',
  tsx: 'text/plain',
  json: 'application/json',
};

export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Give the browser time to start the download before the URL goes away.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

export function downloadFile(fileName: string, language: CodeLanguage, content: string): void {
  downloadBlob(fileName, new Blob([content], { type: `${MIME[language]};charset=utf-8` }));
}

/** A zip with the project in a folder of its own. fflate loads on first use. */
export async function downloadProject(
  folder: string,
  files: readonly ProjectFile[],
): Promise<void> {
  const { strToU8, zipSync } = await import('fflate');
  const entries = Object.fromEntries(
    files.map((file) => [`${folder}/${file.path}`, strToU8(file.content)]),
  );
  const zipped = zipSync(entries, { level: 6 });
  downloadBlob(`${folder}.zip`, new Blob([zipped.slice()], { type: 'application/zip' }));
}

export interface StackBlitzProject {
  title: string;
  /** 'node' runs `npm install` and `npm run dev`; 'html' serves the files as they are. */
  template: 'node' | 'html';
  files: readonly ProjectFile[];
  openFile: string;
}

/** Opens the project in a new StackBlitz tab (a form post). The SDK loads on first use. */
export async function openInStackBlitz(project: StackBlitzProject): Promise<void> {
  const { default: sdk } = await import('@stackblitz/sdk');
  sdk.openProject(
    {
      title: project.title,
      description: 'Made with customchart',
      template: project.template,
      files: Object.fromEntries(project.files.map((file) => [file.path, file.content])),
    },
    { openFile: project.openFile, newWindow: true },
  );
}

/** CodePen's prefill API: a form post with the pen as JSON, in a new tab. */
export function openInCodePen(payload: CodePenPayload): void {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = 'https://codepen.io/pen/define';
  form.target = '_blank';
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'data';
  input.value = JSON.stringify(payload);
  form.append(input);
  document.body.append(form);
  form.submit();
  form.remove();
}
