import { createHash, randomBytes } from "node:crypto";
import { buildMonthlyReportEmail } from "../emails/monthly-report";
import type { EmailLocale } from "../emails/layout";
import { mailFailure, type Mailer } from "../lib/mailer";
import { siteToday } from "../lib/site";
import type { MonthlyReport, ReportService } from "./report";

// The monthly report by email (the user, 2026-12-18). On the 1st of each month a GitHub Actions job (monthly-report.yml):
//   1. start: asks for last month's one-time print link (CRON_SECRET);
//   2. has Chrome open the print page (/report-print) with it, which reads the report here once (print), and save a PDF;
//   3. send: posts the PDF back (CRON_SECRET); it is emailed to every admin who subscribed on the report page.
// The PDF is the browser's own print of the same page, so there is one layout. A month is emailed once.

export const PRINT_TOKEN_TTL_MS = 10 * 60_000;

export interface ReportMailStore {
  subscribed(userId: string): Promise<boolean>;
  setSubscribed(userId: string, on: boolean): Promise<void>;
  /** Who gets the email: admins (the only role that may read the report) who subscribed and have an email, not being deleted. */
  subscribers(): Promise<{ email: string; locale: EmailLocale }[]>;
  mailing(month: string): Promise<{ printedAt: Date | null; sentAt: Date | null } | null>;
  /** Creates the month's row or replaces its print link (a retry), keeping when it was sent. */
  savePrintToken(month: string, hash: string, expiresAt: Date): Promise<void>;
  /** The month of a live link, used up at once (cleared, printedAt set); null when unknown, used or expired. */
  takePrintToken(hash: string, now: Date): Promise<string | null>;
  markSent(month: string, at: Date): Promise<void>;
}

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");

/** The month before the one `today` (YYYY-MM-DD) is in. */
export function previousMonth(today: string): string {
  const [y, m] = today.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export type ReportMailService = ReturnType<typeof createReportMailService>;

export function createReportMailService(deps: { store: ReportMailStore; report: Pick<ReportService, "monthly">; mailer: Mailer; appOrigin: string; now?: () => Date; log?: (line: string) => void }) {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? console.error;
  return {
    subscribed: (userId: string) => deps.store.subscribed(userId),
    setSubscribed: (userId: string, on: boolean) => deps.store.setSubscribed(userId, on),

    /** Last month's print link, or why there is nothing to do (already sent, or nobody subscribed). */
    async start(): Promise<{ due: false; month: string; reason: "sent" | "no_subscribers" } | { due: true; month: string; token: string }> {
      const month = previousMonth(siteToday(now()));
      if ((await deps.store.mailing(month))?.sentAt) return { due: false, month, reason: "sent" };
      if ((await deps.store.subscribers()).length === 0) return { due: false, month, reason: "no_subscribers" };
      const token = randomBytes(32).toString("base64url");
      await deps.store.savePrintToken(month, sha256(token), new Date(now().getTime() + PRINT_TOKEN_TTL_MS));
      return { due: true, month, token };
    },

    /** The report for a live print link, which is used up; null otherwise. */
    async print(token: string): Promise<MonthlyReport | null> {
      const month = await deps.store.takePrintToken(sha256(token), now());
      return month ? deps.report.monthly(month) : null;
    },

    /**
     * Emails the PDF to every subscriber, once per month, and only after the report was printed through its link (so the job
     * cannot send a page that never loaded). "failed" when no email went out, so the job fails and can be run again.
     */
    async send(month: string, pdf: Uint8Array): Promise<{ status: "sent"; sent: number; failed: number } | { status: "already_sent" | "not_printed" | "failed" }> {
      const mailing = await deps.store.mailing(month);
      if (mailing?.sentAt) return { status: "already_sent" };
      if (!mailing?.printedAt) return { status: "not_printed" };
      const [y, m] = month.split("-");
      const filename = `葛城修験_月次アクセス総集計レポート_${y}年${Number(m)}月.pdf`;
      const reportUrl = `${deps.appOrigin}/admin/report?month=${month}`;
      let sent = 0;
      let failed = 0;
      for (const to of await deps.store.subscribers()) {
        try {
          await deps.mailer.send({ ...buildMonthlyReportEmail({ to: to.email, locale: to.locale, month, reportUrl }), attachments: [{ filename, content: Buffer.from(pdf), contentType: "application/pdf" }] });
          sent++;
        } catch (e) {
          failed++;
          log(`[report-mail] not sent: ${mailFailure(e)}`);
        }
      }
      if (sent === 0) return { status: "failed" };
      await deps.store.markSent(month, now());
      return { status: "sent", sent, failed };
    },
  };
}

/** For tests: everything in memory. */
export function createMemoryReportMailStore(init: { users?: { id: string; email: string | null; role: string; locale: EmailLocale; reportEmail?: boolean; deleting?: boolean }[] } = {}) {
  const users = (init.users ?? []).map((u) => ({ ...u, reportEmail: u.reportEmail ?? false }));
  const mailings = new Map<string, { hash: string | null; expiresAt: Date | null; printedAt: Date | null; sentAt: Date | null }>();
  const store: ReportMailStore = {
    subscribed: async (id) => users.find((u) => u.id === id)?.reportEmail ?? false,
    setSubscribed: async (id, on) => {
      const u = users.find((x) => x.id === id);
      if (u) u.reportEmail = on;
    },
    subscribers: async () => users.filter((u) => u.reportEmail && u.role === "admin" && u.email && !u.deleting).map((u) => ({ email: u.email!, locale: u.locale })),
    mailing: async (month) => {
      const r = mailings.get(month);
      return r ? { printedAt: r.printedAt, sentAt: r.sentAt } : null;
    },
    savePrintToken: async (month, hash, expiresAt) => {
      const r = mailings.get(month);
      mailings.set(month, { printedAt: null, sentAt: null, ...r, hash, expiresAt });
    },
    takePrintToken: async (hash, at) => {
      for (const [month, r] of mailings) {
        if (r.hash === hash && r.expiresAt && r.expiresAt > at) {
          Object.assign(r, { hash: null, expiresAt: null, printedAt: at });
          return month;
        }
      }
      return null;
    },
    markSent: async (month, at) => {
      const r = mailings.get(month);
      if (r) r.sentAt = at;
    },
  };
  return store;
}
