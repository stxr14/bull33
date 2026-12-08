import { test, expect } from "vitest";
test("jsdom available", () => { expect(document.createElement("div").tagName).toBe("DIV"); });
