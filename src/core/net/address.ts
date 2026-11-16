/**
 * Address policy for outbound requests made on a user's behalf (SSRF guard): true for every
 * address that is not a public unicast destination. An address that cannot be parsed counts as blocked.
 */

type V4Range = readonly [base: number, bits: number];

const BLOCKED_V4: readonly V4Range[] = [
  [0x00000000, 8], // 0.0.0.0/8 "this network"
  [0x0a000000, 8], // 10/8
  [0x64400000, 10], // 100.64/10 shared address space
  [0x7f000000, 8], // 127/8 loopback
  [0xa9fe0000, 16], // 169.254/16 link-local, cloud metadata
  [0xac100000, 12], // 172.16/12
  [0xc0000000, 24], // 192.0.0/24
  [0xc0a80000, 16], // 192.168/16
  [0xc6120000, 15], // 198.18/15 benchmarking
  [0xe0000000, 4], // 224/4 multicast
  [0xf0000000, 4], // 240/4 reserved, incl. broadcast
];

function parseV4(text: string): number | undefined {
  const parts = text.split(".");
  if (parts.length !== 4) return undefined;
  let value = 0;
  for (const p of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p)) return undefined;
    const n = Number(p);
    if (n > 255) return undefined;
    value = value * 256 + n;
  }
  return value;
}

function blockedV4(value: number): boolean {
  return BLOCKED_V4.some(([base, bits]) => Math.floor(value / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
}

/** Eight 16-bit groups, or undefined when `text` is not an IPv6 address. */
function parseV6(input: string): number[] | undefined {
  let text = input;
  const zone = text.indexOf("%");
  if (zone >= 0) text = text.slice(0, zone);
  if (!text.includes(":")) return undefined;
  let tail: number[] = [];
  const lastColon = text.lastIndexOf(":");
  const last = text.slice(lastColon + 1);
  if (last.includes(".")) {
    const v4 = parseV4(last);
    if (v4 === undefined) return undefined;
    tail = [Math.floor(v4 / 65536), v4 % 65536];
    text = text.slice(0, lastColon + 1) + "0:0";
  }
  const halves = text.split("::");
  if (halves.length > 2) return undefined;
  const group = (s: string) => (/^[0-9a-fA-F]{1,4}$/.test(s) ? parseInt(s, 16) : undefined);
  const side = (s: string) => (s === "" ? [] : s.split(":").map(group));
  const head = side(halves[0]);
  const rest = halves.length === 2 ? side(halves[1]) : [];
  let groups: (number | undefined)[];
  if (halves.length === 2) {
    const fill = 8 - head.length - rest.length;
    if (fill < 1) return undefined;
    groups = [...head, ...new Array<number>(fill).fill(0), ...rest];
  } else {
    groups = head;
  }
  if (groups.length !== 8 || groups.some((g) => g === undefined)) return undefined;
  const out = groups as number[];
  if (tail.length) {
    out[6] = tail[0];
    out[7] = tail[1];
  }
  return out;
}

const embedded = (hi: number, lo: number) => hi * 65536 + lo;

export function isBlockedAddress(ip: string): boolean {
  const v4 = parseV4(ip);
  if (v4 !== undefined) return blockedV4(v4);
  const g = parseV6(ip);
  if (!g) return true;
  if (g.every((x) => x === 0)) return true; // ::
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  const zeros = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
  if (zeros(0, 5) && g[5] === 0xffff) return blockedV4(embedded(g[6], g[7])); // ::ffff:a.b.c.d, both spellings
  if (zeros(0, 4) && g[4] === 0xffff && g[5] === 0) return blockedV4(embedded(g[6], g[7])); // ::ffff:0:a.b.c.d
  if (zeros(0, 6)) return blockedV4(embedded(g[6], g[7])); // ::a.b.c.d (also ::1)
  if (g[0] === 0x64 && g[1] === 0xff9b) {
    if (zeros(2, 6)) return blockedV4(embedded(g[6], g[7])); // 64:ff9b::/96 NAT64
    if (g[2] === 1) return true; // 64:ff9b:1::/48 local-use NAT64
  }
  if (g[0] === 0x2002) return blockedV4(embedded(g[1], g[2])); // 2002::/16 6to4
  return false;
}
