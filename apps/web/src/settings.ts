// Settings of the web app. Every fixed number lives here. Other tasks add their own settings.

/** The map never zooms closer than this visible width at the equator (about a continent), in km. */
export const MIN_VISIBLE_WIDTH_KM = 3000;

/** Replay playback advances one Bin per this many milliseconds. Fixed; the user does not change it. */
export const PLAY_RATE_MS = 800;

/** Largest replay bundle in dist/site/catalog, gzip-compressed, in KB. The build fails above it. */
export const MAX_BUNDLE_KB_COMPRESSED = 600;

/** Largest first-load weight (everything needed before the map chunk), gzip-compressed, in KB. */
export const MAX_FIRST_LOAD_KB_COMPRESSED = 450;
