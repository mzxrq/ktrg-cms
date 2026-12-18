import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { cronRefusal } from "../internal/purge-routes";
import { MONTH_PATTERN } from "./report";
import type { ReportMailService } from "./report-mail";

/** Below Vercel's 4.5 MB request limit, with room for the multipart wrapping. */
export const MAX_REPORT_PDF_BYTES = 4 * 1024 * 1024;

export interface ReportMailServices extends KitServices {
  reportMail: ReportMailService;
}

/** The monthly report by email (see report-mail.ts): the admin's own switch, the print link's read, and the scheduler's two steps. */
export function reportMailRoutes(getServices: () => ReportMailServices, opts: RouteOptions, cronSecret: string | undefined) {
  const { plugins } = routeKit(getServices, opts);
  const refuse = cronRefusal(cronSecret);
  return (
    new Elysia({ detail: { tags: ["Report"] } })
      .use(plugins)
      // The admin's own choice: only someone who may read the report may ask for it by email.
      .get("/admin/report/subscription", async ({ user }) => ({ ok: true as const, subscribed: await getServices().reportMail.subscribed(user.id) }), {
        auth: "report.read",
        detail: { summary: "Whether the signed-in admin gets the monthly report by email" },
      })
      .put(
        "/admin/report/subscription",
        async ({ user, body }) => {
          await getServices().reportMail.setSubscribed(user.id, body.subscribed);
          return { ok: true as const, subscribed: body.subscribed };
        },
        {
          auth: "report.read",
          rateLimit: { adminWriteUser: "user.id" },
          body: t.Object({ subscribed: t.Boolean() }),
          detail: { summary: "Turn the monthly report email on or off for the signed-in admin" },
        },
      )
      // Read by the web app's print page for the scheduler's Chrome, with no session: the one-time link is the only key, sent in
      // a header (never logged as part of an address here). Used up on the first read.
      .get(
        "/report-print",
        async ({ headers, set }) => {
          const token = headers["x-print-token"];
          const report = token ? await getServices().reportMail.print(token) : null;
          return report ? { ok: true as const, ...report } : fail(set, 401, "unauthenticated");
        },
        { rateLimit: { reportPrintIp: "ip" }, detail: { hide: true } },
      )
      .group("/internal/monthly-report", { detail: { hide: true } }, (g) =>
        g
          .post("/start", async ({ headers, set }) => refuse(headers.authorization, set) ?? { ok: true as const, ...(await getServices().reportMail.start()) })
          .post(
            "/send",
            async ({ headers, body, set }) => {
              const no = refuse(headers.authorization, set);
              if (no) return no;
              const pdf = new Uint8Array(await body.file.arrayBuffer());
              // A PDF starts with "%PDF-": anything else (an error page saved by Chrome would still be a PDF, so this is only a sanity check).
              if (new TextDecoder().decode(pdf.subarray(0, 5)) !== "%PDF-") return fail(set, 422, "validation_failed");
              const result = await getServices().reportMail.send(body.month, pdf);
              if (result.status === "failed") return fail(set, 502, "internal_error");
              if (result.status === "not_printed") return fail(set, 409, "conflict");
              return { ok: true as const, ...result };
            },
            { body: t.Object({ month: t.String({ pattern: MONTH_PATTERN }), file: t.File({ maxSize: MAX_REPORT_PDF_BYTES }) }) },
          ),
      )
  );
}
