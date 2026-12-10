import { describe, test, expect } from "vitest";
import { isNsfw, rot13 } from "../../app/lib/nsfw.js";

describe("isNsfw", () => {
  test("profanity, sexual terms and slurs are flagged", () => {
    for (const n of ["WHAT THE FUCK", "motherfucker", "Bullshit", "son of a bitch", "rape alarm", "fast gooning", "Sexy sax", "dick sound", "Porn hub intro", "kys"]) expect(isNsfw(n), n).toBe(true);
    for (const n of [rot13("avttn jung"), rot13("snttbg"), rot13("ergneq fbhaq"), rot13("fcvp"), rot13("xvxr")]) expect(isNsfw(n), rot13(n)).toBe(true);
  });
  test("censored, leetspeak and stretched spellings are caught", () => {
    for (const n of ["r*pe", "f*ck this", "sh*t", "b!tch", "sh1t", "FUUUUUCK", "a$$", "Fück", "rapist", "Something In My Ass!", "the llama's ass!", "shut yo btch up", "STFU", "WTF!!"]) expect(isNsfw(n), n).toBe(true);
  });
  test("innocent names are left alone", () => {
    for (const n of ["Samsung Bass Boosted Alarm", "Grape juice", "Peacock call", "Classic", "Scrape", "Document", "Cocktail", "Assassin's Creed", "VINE BOOM SOUND", "Sussex", "Analyse", "Shiitake", "Title card", "Raccoon", "Cucumber", "Therapist", "****", "Disc 13.", "BRUH!!!"]) {
      expect(isNsfw(n), n).toBe(false);
    }
  });
});
