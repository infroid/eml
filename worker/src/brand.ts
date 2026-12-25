// The logo, shared by the Worker's pages and the owner app. scripts/brand.mjs supplies both constants.
declare const __BRAND__: { logo: string; symbol: string };
declare const __DESIGN__: string;

export const LOGO = __BRAND__.logo;
export const SYMBOL = __BRAND__.symbol;
/** Version of /eml.css and /eml.js that this build goes with. */
export const DESIGN = __DESIGN__;
