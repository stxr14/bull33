import { describe, it, expect } from "vitest";
import { LUCIDE, icon, siteHost, faviconUrl, fallbackBadge, BADGE_COLORS } from "../../app/ui/icons.js";

const NEEDED = "arrow-left arrow-right rotate-cw lock maximize-2 minimize-2 plus x globe search gamepad-2 audio-lines sparkles gift settings chevron-down music volume-2 upload trash-2 refresh-cw external-link log-in square clapperboard square-pen panel-left arrow-up copy check circle-alert star history bookmark".split(" ");

describe("lucide icons", () => {
  it("has every UI icon the app uses", () => {
    for (const n of NEEDED) expect(LUCIDE[n], n).toBeTruthy();
  });
  it("renders a 24x24 stroked svg and falls back to globe", () => {
    const m = icon("music");
    expect(m).toMatch(/^<svg [^>]*viewBox="0 0 24 24"/);
    expect(m).toContain('stroke="currentColor"');
    expect(m).toContain('stroke-width="1.75"');
    expect(m).toContain('fill="none"');
    expect(icon("nope")).toBe(icon("globe"));
    expect(icon("__proto__")).toBe(icon("globe"));
  });
});

describe("site icons", () => {
  it("extracts the hostname as written", () => {
    expect(siteHost("https://www.youtube.com")).toBe("www.youtube.com");
    expect(siteHost("https://music.youtube.com/watch?v=1")).toBe("music.youtube.com");
    expect(siteHost("https://WWW.Twitch.tv/")).toBe("www.twitch.tv");
    expect(siteHost("https://kick.com")).toBe("kick.com");
    expect(siteHost("not a url")).toBe("");
  });
  it("builds the DuckDuckGo favicon URL", () => {
    expect(faviconUrl("https://www.youtube.com", "https://proxy.example.com/")).toBe("https://proxy.example.com/favicon?host=www.youtube.com");
    expect(faviconUrl("https://www.youtube.com")).toBe("");
    expect(faviconUrl("nope", "https://p.example.com")).toBe("");
  });
  it("gives a stable first-letter badge in the blue palette", () => {
    const a = fallbackBadge("Kick", "https://kick.com");
    expect(a.letter).toBe("K");
    expect(BADGE_COLORS).toContain(a.color);
    expect(fallbackBadge("other", "https://kick.com").color).toBe(a.color);
    expect(fallbackBadge(" discord", "https://discord.com/app").letter).toBe("D");
    expect(fallbackBadge("", "bad").letter).toBe("?");
  });
});
