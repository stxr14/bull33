// Shortcut glyphs: original, generic drawings in one light-blue/white palette (24x24). Not brand logos.
const INK = "#bfe3ff", SOFT = "#ffffff";
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  youtube: svg(`<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10 9.5v5l4.5-2.5z" fill="${SOFT}" stroke="${SOFT}"/>`),
  tiktok: svg(`<path d="M10 17.5a3 3 0 1 1-3-3"/><path d="M13 4v11.5a3 3 0 0 1-3 3"/><path d="M13 4c.3 2.3 1.8 3.8 4.5 4"/>`),
  geforce: svg(`<rect x="3" y="4.5" width="18" height="11" rx="2"/><path d="M9 20h6M12 15.5V20"/><path d="M10.5 8.5l4 2-4 2z" fill="${SOFT}" stroke="${SOFT}"/>`),
  roblox: svg(`<rect x="5.5" y="5.5" width="13" height="13" rx="2.5" transform="rotate(14 12 12)"/><rect x="10" y="10" width="4" height="4" rx=".8" fill="${SOFT}" stroke="${SOFT}" transform="rotate(14 12 12)"/>`),
  gd: svg(`<rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/><path d="M8 16l3-3.5 2 2 3-5" /><circle cx="8.5" cy="8.5" r="1" fill="${SOFT}" stroke="${SOFT}"/>`),
  kick: svg(`<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M10 9v6M10 12l4-3M10 12l4 3" stroke="${SOFT}"/>`),
  twitch: svg(`<path d="M5 4h15v10l-4 4h-4l-3 3v-3H5z"/><path d="M12 8v4M16 8v4" stroke="${SOFT}"/>`),
  snapchat: svg(`<path d="M12 4c-3 0-4.5 2.2-4.5 5v2.5L5 14c1.2.8 2.2 1 3 1 .4 1.5 1.6 2.5 4 2.5s3.6-1 4-2.5c.8 0 1.8-.2 3-1l-2.5-2.5V9c0-2.8-1.5-5-4.5-5z" fill="rgba(255,255,255,.12)"/>`),
  instagram: svg(`<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".9" fill="${SOFT}" stroke="${SOFT}"/>`),
  discord: svg(`<path d="M5 6.5C5 5.7 5.7 5 6.5 5h11c.8 0 1.5.7 1.5 1.5v8c0 .8-.7 1.5-1.5 1.5H12l-4 3.5V16H6.5C5.7 16 5 15.3 5 14.5z"/><circle cx="9.5" cy="10.5" r="1" fill="${SOFT}" stroke="${SOFT}"/><circle cx="14.5" cy="10.5" r="1" fill="${SOFT}" stroke="${SOFT}"/>`),
  music: svg(`<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.8" cy="17.5" r="2.5" fill="rgba(255,255,255,.12)"/><circle cx="16.8" cy="15.5" r="2.5" fill="rgba(255,255,255,.12)"/>`),
  globe: svg(`<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3.2 3 3.2 15 0 18c-3.2-3-3.2-15 0-18z"/>`),
};

// Returns the SVG markup for a named icon, or the globe when the name is unknown.
export function icon(name) {
  return Object.hasOwn(ICONS, name) ? ICONS[name] : ICONS.globe;
}
