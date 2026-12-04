import { join } from "node:path";
import { fatalLine, installFatalHandlers } from "./fatal";
import { resolveRoot } from "./paths";
import { defaultRunAddSourceDeps, runAddSource } from "./run-add-source";
import { defaultRunBuildDigestDeps, runBuildDigest } from "./run-build-digest";
import { defaultRunFetchDeps, runFetch } from "./run-fetch";
import { defaultRunProbeTranscriptsDeps, runProbeTranscripts } from "./run-probe-transcripts";
import { defaultRunTranscriptsDeps, runTranscripts } from "./run-transcripts";

async function main(): Promise<number> {
  const command = process.argv[2];
  if (command !== "fetch" && command !== "add-source" && command !== "remove-source" && command !== "settings" && command !== "guests" && command !== "newsletter" && command !== "demo" && command !== "usage" && command !== "probe-transcripts" && command !== "transcripts" && command !== "summarise" && command !== "build-digest" && command !== "send" && command !== "notify-failure" && command !== "check-sent" && command !== "check-mail" && command !== "test-mail" && command !== "backup" && command !== "record-run") {
    console.error(`Unknown command: ${command ?? "(none)"}. Usage: fetch | add-source <url> | remove-source <@handle|feed url> | settings show|set-filters|set-model|set-pool|set-recipients|default-recipients|restore|default | guests list|invite|reinvite|disable|enable|remove | newsletter counts|remove|prune|send | demo counts|list|remove|prune | usage [--week <YYYY-Www>] | probe-transcripts | transcripts [<video-id>] | summarise [--force] [<video-id>] | build-digest [--tuesday] | send [--tuesday|<YYYY-Www-d>|<YYYY-Www>] | notify-failure --unit <ai-digest-*.service> --status <text> | check-sent [--previous|--tuesday] | check-mail | test-mail | backup | record-run --mode <m> --started <s> --ended <s> --exit <n> --tag <sha> [--alert yes|no] [--reasons <list>] [--step <name>:<exit>:<s>[:skipped]]...`);
    return 2;
  }
  // The probe reads no file and needs no secret: it runs before the root and .env are touched.
  if (command === "probe-transcripts") return runProbeTranscripts(defaultRunProbeTranscriptsDeps(), process.argv.slice(3));
  // AI_DIGEST_ROOT is read from the real process environment only: inside .env it has no effect.
  const root = resolveRoot(process.env);
  try {
    process.loadEnvFile(join(root, ".env"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  if (command === "add-source") return runAddSource(defaultRunAddSourceDeps(root), process.argv[3]);
  if (command === "remove-source") {
    // Local edit under the store lock: no network, no key.
    const { runRemoveSource, defaultRunRemoveSourceDeps } = await import("./run-remove-source");
    return runRemoveSource(defaultRunRemoveSourceDeps(root), process.argv[3]);
  }
  if (command === "settings") {
    // Local edit of the portal's settings (own store, no network, no key); lazy like remove-source.
    const { runSettings, defaultRunSettingsDeps } = await import("./run-settings");
    return runSettings(defaultRunSettingsDeps(root), process.argv.slice(3));
  }
  if (command === "guests") {
    // Guest invitations and their state (own store, nodemailer only for invite); lazy like settings.
    const { runGuests, defaultRunGuestsDeps } = await import("./run-guests");
    return runGuests(defaultRunGuestsDeps(root), process.argv.slice(3));
  }
  if (command === "newsletter") {
    // Newsletter subscribers (own store, no network, no key); lazy like guests.
    const { runNewsletter, defaultRunNewsletterDeps } = await import("./run-newsletter");
    return runNewsletter(defaultRunNewsletterDeps(root), process.argv.slice(3));
  }
  if (command === "demo") {
    // Demo contacts (own store, no network, no key); lazy like newsletter.
    const { runDemo, defaultRunDemoDeps } = await import("./run-demo");
    return runDemo(defaultRunDemoDeps(root), process.argv.slice(3));
  }
  if (command === "usage") {
    // Read-only over usage.db and the engine database; no network, no key. Lazy like settings.
    const { runUsage, defaultRunUsageDeps } = await import("./run-usage");
    return runUsage(defaultRunUsageDeps(root), process.argv.slice(3));
  }
  if (command === "transcripts") return runTranscripts(defaultRunTranscriptsDeps(root), process.argv.slice(3));
  if (command === "build-digest") return runBuildDigest(defaultRunBuildDigestDeps(root), process.argv.slice(3));
  if (command === "notify-failure") {
    // Lazy like send: nodemailer loads only here.
    const { runNotifyFailure, defaultRunNotifyFailureDeps } = await import("./run-notify-failure");
    return runNotifyFailure(defaultRunNotifyFailureDeps(), process.argv.slice(3));
  }
  if (command === "check-mail") {
    // Lazy like send: nodemailer loads only here. No database, no sources.
    const { runCheckMail, defaultRunCheckMailDeps } = await import("./run-check-mail");
    return runCheckMail(defaultRunCheckMailDeps(), process.argv.slice(3));
  }
  if (command === "test-mail") {
    // Lazy like send: nodemailer loads only here. Reads the stored list from settings.db; needs no other database.
    const { runTestMail, defaultRunTestMailDeps } = await import("./run-test-mail");
    return runTestMail(defaultRunTestMailDeps(root), process.argv.slice(3));
  }
  if (command === "backup") {
    // Reads the database read-only and needs no secret; lazy like the other server-side commands.
    const { runBackup, defaultRunBackupDeps } = await import("./run-backup");
    return runBackup(defaultRunBackupDeps(root), process.argv.slice(3));
  }
  if (command === "record-run") {
    // Writes only runs.db (its own track); needs no secret, no network, no ai-digest.db.
    const { runRecordRun, defaultRunRecordRunDeps } = await import("./run-record-run");
    return runRecordRun(defaultRunRecordRunDeps(root), process.argv.slice(3));
  }
  if (command === "check-sent") {
    const { runCheckSent, defaultRunCheckSentDeps } = await import("./run-check-sent");
    return runCheckSent(defaultRunCheckSentDeps(root), process.argv.slice(3));
  }
  if (command === "send") {
    // Loaded lazily: other commands never load nodemailer or markdown-it.
    const { runSend, defaultRunSendDeps } = await import("./run-send");
    return runSend(defaultRunSendDeps(root), process.argv.slice(3));
  }
  if (command === "summarise") {
    // Loaded lazily: fetch, transcripts and probe-transcripts must not depend on the Agent SDK loading.
    const { runSummarise, defaultRunSummariseDeps } = await import("./run-summarise");
    return runSummarise(defaultRunSummariseDeps(root), process.argv.slice(3));
  }
  return runFetch(defaultRunFetchDeps(root));
}

installFatalHandlers(process);

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    // Message only (URL userinfo hidden): never the object or a stack trace.
    console.error(fatalLine(err));
    process.exitCode = 2;
  },
);
