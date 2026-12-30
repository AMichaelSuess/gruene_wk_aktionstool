import type { EmailType } from "@prisma/client";
import { logServerError } from "./audit";
import type { ChapterInfo } from "./chapter";
import { chapterDb, type ChapterDb } from "./chapter-db";
import { liveChapters } from "./chapter-settings";
import { STATUS_SENT } from "./email-log";

/**
 * Prevents overlapping runs of one cron job within this process. Mail jobs
 * run for minutes (delays between mails), so a retried or double-triggered
 * task would otherwise send everything twice in parallel.
 */
export function createRunGuard() {
  let running = false;
  return async function runExclusive<T>(fn: () => Promise<T>): Promise<{ ran: false } | { ran: true; result: T }> {
    if (running) return { ran: false };
    running = true;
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
  /** Before every email */
  pause: () => Promise<void>;
}

/**
 * Does the work of a mail job for every chapter that is live. Chapters with the same mail
 * server take turns and share the pauses, the others run at the same time. An error in one
 * chapter is logged and doesn't stop the others.
 */
export async function forEachChapter<T>(job: string, work: (run: ChapterRun) => Promise<T>): Promise<{ results: T[]; failedChapters: string[] }> {
  const results: T[] = [];
  const failedChapters: string[] = [];
  const byServer = new Map<string | null, ChapterInfo[]>();
  for (const chapter of await liveChapters()) {
    byServer.set(chapter.smtpProfile, [...(byServer.get(chapter.smtpProfile) ?? []), chapter]);
  }
  await Promise.all(
    [...byServer.values()].map(async (chapters) => {
      const pause = createPause();
      for (const chapter of chapters) {
        try {
          results.push(await work({ chapter, db: chapterDb(chapter.id), pause }));
        } catch (error) {
          logServerError(`${job} (chapter ${chapter.id})`, error);
          failedChapters.push(chapter.id);
        }
      }
    })
  );
  return { results, failedChapters };
}

/**
 * The answer of a job: 500 if it failed in a chapter or an email wasn't sent, so the scheduler
 * reports it. Another run sends only what is missing, see alreadyNotified().
 */
export const jobStatus = (failedChapters: string[], emailsFailed = 0) => ({ status: failedChapters.length > 0 || emailsFailed > 0 ? 500 : 200 });

export const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

// Daily jobs: a recipient gets at most one mail of a type within this window,
// even if the job is triggered again (manual run, platform retry)
const RESEND_WINDOW_MS = 12 * 60 * 60 * 1000;

/** Recipients who already received a mail of this type in the last 12 hours. */
export async function alreadyNotified(db: ChapterDb, type: EmailType, now = new Date()): Promise<Set<string>> {
  const logs = await db.emailLog.findMany({
    where: {
      type: type,
      status: STATUS_SENT,
      sentAt: { gte: new Date(now.getTime() - RESEND_WINDOW_MS) },
    },
    select: { recipientEmail: true },
  });
  return new Set(logs.map((l) => l.recipientEmail));
}
