import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import type { ReportService } from "./report-service";

export interface ReportServices extends KitServices {
  reports: ReportService;
}

const DAY = t.String({ pattern: "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$" });
const MONTH = t.String({ pattern: "^20\\d{2}-(0[1-9]|1[0-2])$" });
const EMAIL = t.String({ maxLength: 254, pattern: "^[^\\s@,;<>\"]+@[^\\s@,;<>\"]+\\.[^\\s@,;<>\"]+$" });

export function reportRoutes(getServices: () => ReportServices, opts: RouteOptions) {
  const { plugins } = routeKit(getServices, opts);
  return new Elysia({ prefix: "/admin/reports", detail: { tags: ["Reports"] } })
    .use(plugins)
    .get("/monthly", async ({ query }) => ({ ok: true as const, report: await getServices().reports.monthlyReport(query.month ?? getServices().reports.thisMonth()) }), {
      auth: "report.read",
      query: t.Object({ month: t.Optional(MONTH) }),
      detail: { summary: "One month's numbers for the report page" },
    })
    .get(
      "/visits.csv",
      async ({ query, set, user, status }) => {
        // Both are required, but checked here: validation runs before the login check, and a signed-out caller gets the 401.
        const { from, to } = query;
        if (!from || !to || from > to) return status(422, fail(set, 422, "validation_failed"));
        const s = getServices();
        // Recorded before the file starts: once it is streaming there is no later moment that is sure to run.
        await s.audit.record({ actorUserId: user.id, action: "report.export", targetId: null });
        const chunks = s.reports.exportCsv(from, to);
        const encoder = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({
          async pull(controller) {
            const next = await chunks.next();
            if (next.done) controller.close();
            else controller.enqueue(encoder.encode(next.value));
          },
          async cancel() {
            await chunks.return(undefined);
          },
        });
        return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="visits-${from}_${to}.csv"`, "cache-control": "no-store" } });
      },
      { auth: "report.manage", rateLimit: { adminWriteUser: "user.id" }, query: t.Object({ from: t.Optional(DAY), to: t.Optional(DAY) }), detail: { summary: "Download the raw page views as CSV" } },
    )
    .get("/email-settings", async () => ({ ok: true as const, ...(await getServices().reports.emailSettings()) }), {
      auth: "report.manage",
      detail: { summary: "Whether the monthly report email is on, and who gets it" },
    })
    .put(
      "/email-settings",
      async ({ body, set, status }) => {
        if (!(await getServices().reports.saveEmailSettings(body))) return status(422, fail(set, 422, "validation_failed"));
        return { ok: true as const };
      },
      { auth: "report.manage", rateLimit: { adminWriteUser: "user.id" }, audit: "report.settings", body: t.Object({ enabled: t.Boolean(), recipients: t.Array(EMAIL, { maxItems: 10 }) }), detail: { summary: "Turn the monthly report email on or off, and set who gets it" } },
    )
    .post(
      "/email-test",
      async ({ user, set, status }) => {
        if (!user.email) return status(409, fail(set, 409, "no_email"));
        await getServices().reports.sendTest(user.email);
        return { ok: true as const };
      },
      { auth: "report.manage", rateLimit: { adminWriteUser: "user.id" }, audit: "report.test_send", detail: { summary: "Send last month's report to yourself" } },
    );
}
