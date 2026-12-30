import type { EmailType } from "@prisma/client";
import { logServerError } from "./audit";
import type { ChapterInfo } from "./chapter";
import { chapterDb, type ChapterDb } from "./chapter-db";
import { liveChapters } from "./chapter-settings";
import { STATUS_SENT } from "./email-log";
import { log } from "./log";

/**
 * Prevents overlapping runs of one cron job within this process. Mail jobs
 * run for minutes (delays between mails), so a retried or double-triggered
 * task would otherwise send everything twice in parallel.
 */
export function createRunGuard(job: string) {
  let running = false;
  return async function runExclusive<T>(fn: () => Promise<T>): Promise<{ ran: false } | { ran: true; result: T }> {
    if (running) {
      log.warn("JOB_SKIPPED", { job, reason: "still running" });
      return { ran: false };
    }
    running = true;
    // A run that has no end in the log was cut off, e.g. by a deployment
    log.info("JOB_STARTED", { job });
    try {
      return { ran: true, result: await fn() };
    } finally {
      running = false;
    }
  };
}

/**
 * A wait of 25 to 45 seconds between two emails, so the mail server doesn't take them for
 * spam; none before the first one.
 */
export function createPause(): () => Promise<void> {
  let first = true;
  return async () => {
    if (first) {
      first = false;
      return;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 25_000 + Math.random() * 20_000));
  };
}

export interface ChapterRun {
  chapter: ChapterInfo;
  db: ChapterDb;
  /** When the job started, the same for every chapter: a long run passes midnight, and "tomorrow" must stay the same day */
  startedAt: Date;
  /** Before every email */
  pause: () => Promise<void>;
}

/**
 * Does the work of a mail job for every chapter that is live, one after the other: they share
 * the mail server and so the pauses. An error in one chapter is logged and doesn't stop the others.
 */
export async function forEachChapter<T>(job: string, work: (run: ChapterRun) => Promise<T>): Promise<{ results: T[]; failedChapters: string[] }> {
  const results: T[] = [];
  const failedChapters: string[] = [];
  const pause = createPause();
  const startedAt = new Date();
  for (const chapter of await liveChapters()) {
    try {
      results.push(await work({ chapter, db: chapterDb(chapter.id), startedAt, pause }));
    } catch (error) {
      logServerError(job, error, { chapterId: chapter.id });
      failedChapters.push(chapter.id);
    }
  }
  return { results, failedChapters };
}

/**
 * The answer of a job: 500 if it failed in a chapter or an email wasn't sent, so the scheduler
 * reports it. Another run sends only what is missing, see alreadyNotified().
 */
export const jobStatus = (failedChapters: string[], emailsFailed = 0) => ({ status: failedChapters.length > 0 || emailsFailed > 0 ? 500 : 200 });

/** The end of a job in the log, with what it did. Every single failure has its own line */
export function logJobFinished(job: string, startedAt: Date, counts: Record<string, number>) {
  const failed = Object.entries(counts).some(([key, count]) => /failed/i.test(key) && count > 0);
  log[failed ? "warn" : "info"]("JOB_FINISHED", { job, seconds: Math.round((Date.now() - startedAt.getTime()) / 1000), ...counts });
}

export const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

// Daily jobs: a recipient gets at most one mail of a type within this window,
// even if the job is triggered again (manual run, platform retry)
const RESEND_WINDOW_MS = 12 * 60 * 60 * 1000;

/** Recipients who already received a mail of this type in the 12 hours before the job started, or since. */
export async function alreadyNotified(db: ChapterDb, type: EmailType, startedAt: Date): Promise<Set<string>> {
  const logs = await db.emailLog.findMany({
    where: {
      type: type,
      status: STATUS_SENT,
      sentAt: { gte: new Date(startedAt.getTime() - RESEND_WINDOW_MS) },
    },
    select: { recipientEmail: true },
  });
  return new Set(logs.map((l) => l.recipientEmail));
}
