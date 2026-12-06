import { APP_NAME } from './brand.ts';

export function App() {
  return (
    <main className="flex h-full items-center justify-center bg-neutral-950 text-neutral-200">
      <h1 className="text-2xl font-semibold tracking-tight">{APP_NAME}</h1>
    </main>
  );
}
