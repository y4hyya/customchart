/** Where `npm run preview` serves the production build during e2e runs. */
export const APP_PORT = 4173;
export const APP_ORIGIN = `http://localhost:${String(APP_PORT)}`;

/** A made-up origin the exported HTML is served from, so it runs like a file on someone's site. */
export const EXPORT_ORIGIN = 'https://export.customchart.test';
