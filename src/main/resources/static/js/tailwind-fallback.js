/*
 * Offline stand-in for the Tailwind CDN script.
 *
 * header.jspf loads https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4 and, when that request fails
 * (the viva may be offline), loads this file instead. The app no longer needs Tailwind to render:
 * every page is styled by css/tokens.css and css/components.css, which carry their own small reset and
 * use semantic tokens only. The 287 KB vendored copy of Tailwind that used to live here shipped
 * Tailwind's default colour palette (raw hex and untinted slate/gray), which the design system bans,
 * and nothing in the markup used its utilities. It stays available in git history (commit 0f32081).
 *
 * This shim only records that the fallback ran, so a page can be told apart from the online one.
 */
document.documentElement.setAttribute('data-tailwind', 'offline-shim');
