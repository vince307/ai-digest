// TEST-ONLY SMTP sink for the E2E suite (a Playwright webServer entry; no product code knows about it).
// Receives mail on 127.0.0.1:<port> and writes each message to $AI_DIGEST_E2E_DIR/mail/<n>.eml.
// Usage: tsx tests/e2e/support/smtp-sink.ts <port>
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SMTPServer } from "smtp-server";
import { SINK_REJECT_ADDRESS } from "./seed-constants";

const port = Number(process.argv[2]);
const dir = process.env.AI_DIGEST_E2E_DIR;
if (!Number.isInteger(port) || port < 1024 || port === 3000 || port === 4321 || !dir) {
  console.error("smtp-sink: needs a port argument (not 3000/4321) and AI_DIGEST_E2E_DIR");
  process.exit(2);
}
const mailDir = join(dir, "mail");
mkdirSync(mailDir, { recursive: true });

let n = 0;
const server = new SMTPServer({
  // The built-in self-signed certificate offers STARTTLS; the portal under test trusts it through its E2E env.
  authOptional: false,
  onAuth(_auth, _session, callback) {
    callback(null, { user: "e2e" });
  },
  // One marker address is refused per recipient (550), so a send to it and another address is a partial send.
  onRcptTo(address, _session, callback) {
    if (address.address.toLowerCase() === SINK_REJECT_ADDRESS) {
      return callback(Object.assign(new Error("550 5.1.1 recipient rejected (e2e sink)"), { responseCode: 550 }));
    }
    callback();
  },
  onData(stream, _session, callback) {
    const chunks: Buffer[] = [];
    stream.on("data", (c: Buffer) => chunks.push(c));
    stream.on("end", () => {
      n += 1;
      const tmp = join(mailDir, `.${n}.tmp`);
      writeFileSync(tmp, Buffer.concat(chunks));
      // Rename makes the message appear whole (the helper only counts `<n>.eml`).
      renameSync(tmp, join(mailDir, `${n}.eml`));
      callback();
    });
  },
});
server.on("error", (e) => {
  console.error(`smtp-sink: ${e.message}`);
});
server.listen(port, "127.0.0.1", () => console.log(`smtp-sink: listening on 127.0.0.1:${port}`));
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => server.close(() => process.exit(0)));
