import { useEffect } from 'react';

import { importConfig } from '../config/schema.ts';
import { readShareHash } from '../config/shareLink.ts';
import { useServices } from '../state/context.tsx';
import { openImported, reportUnreadable } from './openConfig.ts';

/**
 * Opens a share link pasted into the address bar of an open tab (the page doesn't reload, only
 * the hash changes). Links in the URL at startup are read in `startup.ts`.
 */
export function useShareLinks(): void {
  const { defaults, studio, ui } = useServices();
  useEffect(() => {
    const onHashChange = () => {
      const link = readShareHash(window.location.hash);
      if (link.kind === 'none') return;
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
      const title = "The shared link couldn't be opened";
      if (link.kind === 'invalid') {
        reportUnreadable(ui, title, link.error);
        return;
      }
      const result = importConfig(link.value, defaults);
      if (result.ok) openImported({ studio, ui }, result, 'the shared chart');
      else reportUnreadable(ui, title, result.error);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [defaults, studio, ui]);
}
