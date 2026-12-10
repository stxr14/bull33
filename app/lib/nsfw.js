// Flags soundboard names with profanity, sexual terms or slurs. The word lists are ROT13 so the repo
// doesn't carry slurs in plain text; decode with rot13() to read or edit them.
export const rot13 = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode(97 + ((c.charCodeAt(0) - 97 + 13) % 26)));

// Matched anywhere inside a word ("motherfucker", "bullshit").
const ANYWHERE = rot13("shpx shx spx fuvg ovgpu avttre avttn avoon snttbg sntbg phag ergneq juber cbea chffl cravf intvan qvyqb oybjwbo unaqwbo zbgures wvmm genaal puvax jrgonpx ornare fyhg uragnv ahqr obbo ubeal betnfz nffubyr onfgneq gjng jnax zvys afsj tbbavat").split(" ");
// Matched only as a whole word, because they hide inside innocent ones ("bass", "grape", "peacock", "document").
const WHOLE = rot13("nff nffrf qvpx qvpxf pbpx pbpxf encr encrq encvat encrf encvfg encvfgf phz phzzvat frk frkl snt sntf fcvp fcvpf xvxr xvxrf pbba pbbaf tbbx tbbxf qlxr qlxrf arteb artebrf gvg gvgf anmv uvgyre xlf ogpu ovpu ovngpu jgs fgsh zs").split(" ");

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s" };

// Lowercase, strip accents, undo leetspeak, squash stretched letters ("fuuuuck" -> "fuck"; doubles stay, so "ass" keeps its s's).
// "*" survives as a wildcard for censored spellings ("f*ck", "r*pe").
export function words(name) {
  const s = String(name ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[!|](?=[a-z0-9])/g, "i") // "b!tch" -> "bitch", but a trailing "!" stays punctuation
    .replace(/[0134578@$]/g, (c) => LEET[c] ?? c)
    .replace(/([a-z])\1{2,}/g, "$1");
  return s.split(/[^a-z*]+/).filter(Boolean);
}

// token[i..] matches word, where "*" in the token stands for any one letter. At least two real letters must match.
function matchAt(token, word, i) {
  let real = 0;
  for (let j = 0; j < word.length; j++) {
    const c = token[i + j];
    if (c === undefined) return false;
    if (c === "*") continue;
    if (c !== word[j]) return false;
    real++;
  }
  return real >= 2;
}

export function isNsfw(name) {
  for (const t of words(name)) {
    for (const w of WHOLE) if (t.length === w.length && matchAt(t, w, 0)) return true;
    for (const w of ANYWHERE) for (let i = 0; i + w.length <= t.length; i++) if (matchAt(t, w, i)) return true;
  }
  return false;
}
