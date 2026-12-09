import { describe, it, expect, vi } from "vitest";
import { renderMarkdown, safeUrl } from "../../app/lib/markdown.js";

const render = (md, opts) => { const d = document.createElement("div"); d.append(renderMarkdown(md, opts)); return d; };

describe("renderMarkdown", () => {
  it("paragraphs, line breaks, bold, italic, inline code", () => {
    const d = render("Hello **big** and *small* and _also_ with `x < y`\nnext line\n\nSecond para");
    const ps = d.querySelectorAll("p");
    expect(ps).toHaveLength(2);
    expect(ps[0].querySelector("strong").textContent).toBe("big");
    expect([...ps[0].querySelectorAll("em")].map((e) => e.textContent)).toEqual(["small", "also"]);
    expect(ps[0].querySelector("code").textContent).toBe("x < y");
    expect(ps[0].querySelector("br")).not.toBeNull();
    expect(ps[1].textContent).toBe("Second para");
  });
  it("snake_case words are not italic", () => {
    expect(render("a snake_case_name here").querySelector("em")).toBeNull();
  });
  it("nested bold with italic inside", () => {
    const s = render("**bold *it* end** tail").querySelector("strong");
    expect(s.querySelector("em").textContent).toBe("it");
    expect(s.textContent).toBe("bold it end");
  });
  it("lists: unordered, ordered with start", () => {
    const d = render("- one\n- **two**\n\n3. c\n4. d");
    expect([...d.querySelectorAll("ul li")].map((l) => l.textContent)).toEqual(["one", "two"]);
    const ol = d.querySelector("ol");
    expect(ol.getAttribute("start")).toBe("3");
    expect(ol.querySelectorAll("li")).toHaveLength(2);
  });
  it("code blocks keep text verbatim and get a Copy button", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const d = render("```js\nconst a = '<b>';\n**not bold**\n```\nafter");
    const code = d.querySelector(".md-code pre code");
    expect(code.textContent).toBe("const a = '<b>';\n**not bold**");
    expect(d.querySelector(".md-code strong")).toBeNull();
    expect(d.querySelector(".md-lang").textContent).toBe("js");
    const copy = d.querySelector(".md-copy");
    expect(copy).not.toBeNull();
    copy.click();
    expect(writeText).toHaveBeenCalledWith("const a = '<b>';\n**not bold**");
    expect(d.querySelector("p").textContent).toBe("after");
  });
  it("an unclosed fence (mid-stream) still renders as code", () => {
    expect(render("```\npartial").querySelector("pre code").textContent).toBe("partial");
  });
  it("headings, quotes and rules", () => {
    const d = render("# Title\n> quoted **x**\n\n---");
    expect(d.querySelector(".md-h").textContent).toBe("Title");
    expect(d.querySelector("blockquote strong").textContent).toBe("x");
    expect(d.querySelector("hr")).not.toBeNull();
  });
});

describe("links", () => {
  it("http(s) links get rel=noopener and open through onLink", () => {
    const onLink = vi.fn();
    const d = render("see [docs](https://example.com/a?b=1) or https://learnyai.net/x.", { onLink });
    const as = d.querySelectorAll("a");
    expect(as).toHaveLength(2);
    expect(as[0].getAttribute("href")).toBe("https://example.com/a?b=1");
    expect(as[0].getAttribute("rel")).toBe("noopener noreferrer");
    expect(as[0].getAttribute("target")).toBe("_blank");
    expect(as[1].getAttribute("href")).toBe("https://learnyai.net/x");
    expect(as[1].textContent).toBe("https://learnyai.net/x");
    as[0].click();
    expect(onLink).toHaveBeenCalledWith("https://example.com/a?b=1");
  });
  it("safeUrl allows only http and https", () => {
    expect(safeUrl("https://a.com")).toBe("https://a.com/");
    for (const bad of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", " javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x", "file:///c:/x", "/relative", "", null]) expect(safeUrl(bad), String(bad)).toBeNull();
  });
});

describe("XSS", () => {
  it("<script> and HTML in model text render as literal text", () => {
    const d = render('<script>alert(1)</script> <img src=x onerror="alert(2)"> **<b>hi</b>**');
    expect(d.querySelector("script")).toBeNull();
    expect(d.querySelector("img")).toBeNull();
    expect(d.querySelector("b")).toBeNull();
    expect(d.textContent).toContain("<script>alert(1)</script>");
    expect(d.textContent).toContain('<img src=x onerror="alert(2)">');
  });
  it("javascript: links render as plain text", () => {
    for (const md of ["[x](javascript:alert(1))", "[x](JaVaScRiPt:alert(1))", "[x](data:text/html,hi)"]) {
      const d = render(md);
      expect(d.querySelector("a"), md).toBeNull();
      expect(d.textContent, md).toContain("x");
    }
  });
  it("attribute injection through a link URL stays inside href", () => {
    const d = render('[x](https://a.com/"onmouseover="alert(1)) and [y](https://a.com/\'><script>alert(1)</script>)');
    for (const a of d.querySelectorAll("a")) {
      expect([...a.attributes].map((t) => t.name).sort()).toEqual(["class", "href", "rel", "target"]);
      expect(a.getAttribute("href")).not.toMatch(/["<> ]/); // set via setAttribute, so a stray quote cannot end the value anyway
    }
    expect(d.querySelector("script")).toBeNull();
    expect(d.querySelector("[onmouseover]")).toBeNull();
  });
  it("code language label cannot inject markup", () => {
    const d = render("```<img/src=x/onerror=alert(1)>\ncode\n```");
    expect(d.querySelector("img")).toBeNull();
  });
});
