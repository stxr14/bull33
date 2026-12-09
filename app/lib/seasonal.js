// Pure date helpers for the seasonal default theme and the Christmas countdown (local time).

// "christmas" from Dec 1 until the end of Dec 25; "aurora" from Dec 26 until Nov 30.
export function defaultTheme(now = new Date()) {
  const m = now.getMonth(), d = now.getDate();
  return m === 11 && d <= 25 ? "christmas" : "aurora";
}

// The theme actually shown: the seasonal default while themeAuto is on, else the user's pick.
export function effectiveTheme(s, now = new Date()) {
  return s?.themeAuto === false ? s.theme : defaultTheme(now);
}

// Time until the next Christmas (Dec 25, 00:00 local). On Dec 25 itself isChristmas is true.
export function christmasCountdown(now = new Date()) {
  const y = now.getFullYear();
  if (now.getMonth() === 11 && now.getDate() === 25) return { days: 0, hours: 0, minutes: 0, seconds: 0, isChristmas: true };
  let target = new Date(y, 11, 25);
  if (now >= target) target = new Date(y + 1, 11, 25);
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor(total / 3600) % 24, minutes: Math.floor(total / 60) % 60, seconds: total % 60, isChristmas: false };
}

// Milliseconds until the next local midnight (for re-checking the seasonal theme).
export function msToNextMidnight(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}
