import { describe, expect, it } from "vitest";
import { isBlockedAddress } from "./address";

const blockedV4 = [
  "0.0.0.0", "0.1.2.3", "10.0.0.1", "10.255.255.255", "100.64.0.1", "100.127.255.255", "127.0.0.1", "127.255.255.254",
  "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.0.0.1", "192.168.1.1", "198.18.0.1", "198.19.255.255",
  "224.0.0.1", "239.255.255.255", "240.0.0.1", "255.255.255.255",
];
const publicV4 = ["1.1.1.1", "8.8.8.8", "93.184.216.34", "100.63.255.255", "100.128.0.1", "172.15.255.255", "172.32.0.1", "192.0.1.1", "192.167.255.255", "198.17.255.255", "198.20.0.1", "223.255.255.255"];

describe("isBlockedAddress", () => {
  it.each(blockedV4)("blocks IPv4 %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));
  it.each(publicV4)("allows public IPv4 %s", (ip) => expect(isBlockedAddress(ip)).toBe(false));

  it.each([
    "::", "::1", "0:0:0:0:0:0:0:1", "fc00::1", "fd12:3456::1", "fe80::1", "febf::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::FFFF:7F00:1", "::ffff:a9fe:a9fe", "::ffff:169.254.169.254", "::ffff:10.0.0.1", "::ffff:0a00:0001",
    "::7f00:1", "::127.0.0.1",
    "64:ff9b::7f00:1", "64:ff9b::10.0.0.1", "64:ff9b::a9fe:a9fe",
    "2002:7f00:1::", "2002:0a00:0001::1", "2002:a9fe:a9fe::",
    "fe80::1%eth0",
  ])("blocks IPv6 %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each([
    "2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8", "::ffff:0808:0808", "64:ff9b::808:808", "2002:808:808::1",
  ])("allows public IPv6 %s", (ip) => expect(isBlockedAddress(ip)).toBe(false));

  it.each(["", "not an ip", "1.2.3", "1.2.3.4.5", "256.1.1.1", "::g", "1::2::3", ":::", "[::1]", "1.2.3.04x"])(
    "treats the unparsable %j as blocked",
    (ip) => expect(isBlockedAddress(ip)).toBe(true),
  );
});
