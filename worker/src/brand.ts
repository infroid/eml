// The logo, shared by the Worker's pages and the owner app. scripts/brand.mjs supplies __BRAND__ from brand/*.svg.
declare const __BRAND__: { logo: string; symbol: string };

/** Full logo plus the symbol; eml.css shows the symbol alone where the logo would be under its 168px minimum. */
export const LOGO = __BRAND__.logo + __BRAND__.symbol;

/** Browser tab and phone icons. Keep in step with web/index.html. */
export const ICON_LINKS = `<link rel="icon" href="/icons/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" href="/icons/favicon.svg" type="image/svg+xml" sizes="any"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" sizes="180x180"><link rel="manifest" href="/icons/site.webmanifest">`;
