// @vitest-environment node
import { test, expect } from "vitest";
import { isBlockedAddress } from "./netguard.js";

test.each([
  "127.0.0.1", "10.0.0.5", "172.16.3.4", "172.31.255.255", "192.168.1.1",
  "169.254.10.10", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
  "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "::ffff:192.168.0.1", "::ffff:127.0.0.1",
])("blocks %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

test.each(["93.184.216.34", "1.1.1.1", "172.32.0.1", "2606:4700::1111", "::ffff:8.8.8.8"])(
  "allows %s", (ip) => expect(isBlockedAddress(ip)).toBe(false));

test("garbage is blocked", () => expect(isBlockedAddress("not-an-ip")).toBe(true));
