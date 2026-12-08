import net from "node:net";
import dns from "node:dns/promises";

const v4 = new net.BlockList();
for (const [a, p] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]]) {
  v4.addSubnet(a, p, "ipv4");
}
const v6 = new net.BlockList();
for (const [a, p] of [["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96]]) {
  v6.addSubnet(a, p, "ipv6");
}

export function isBlockedAddress(ip) {
  const kind = net.isIP(ip);
  if (kind === 4) return v4.check(ip, "ipv4");
  if (kind === 6) {
    const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return v4.check(mapped[1], "ipv4");
    return v6.check(ip, "ipv6");
  }
  return true;
}

export async function resolveAndCheck(host) {
  if (net.isIP(host)) return isBlockedAddress(host) ? { ok: false } : { ok: true, address: host };
  try {
    const all = await dns.lookup(host, { all: true });
    if (!all.length || all.some((r) => isBlockedAddress(r.address))) return { ok: false };
    return { ok: true, address: all[0].address };
  } catch { return { ok: false }; }
}
