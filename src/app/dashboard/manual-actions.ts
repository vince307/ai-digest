"use server";

import { requestManualRun, type RequestResult } from "../../core/manual/request";
import { MANUAL_KINDS } from "../../core/manual/config";
import { requireSession } from "../session";

/** The thin edge of the manual start: the session first (FR-015), then the one core operation. No redirect. */
export async function startManualRun(kind: string): Promise<RequestResult> {
  await requireSession();
  if (!(MANUAL_KINDS as readonly string[]).includes(kind)) return { ok: false, reason: "io" };
  return requestManualRun(process.env, kind as (typeof MANUAL_KINDS)[number], new Date());
}
