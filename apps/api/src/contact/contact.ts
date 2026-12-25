import { Elysia, t } from "elysia";
import { fail } from "../auth/http";
import { AUTH_LIMITS } from "../auth/rate-limit";
import { routeKit, type KitServices, type RouteOptions } from "../auth/route-kit";
import { flattenUserText, subjectPrefix } from "../emails/layout";
import { mailFailure, type Mailer } from "../lib/mailer";
import { emailSchema } from "../lib/schemas";

// The contact form: the message is mailed to CONTACT_EMAIL and kept nowhere here. Nothing is mailed to the address typed
// (a form that did could be used to spam someone); staff answer it with "reply".

export interface ContactMessage {
  name?: string;
  email: string;
  message: string;
  /** The profile ID the page filled in for someone signed in. It comes from the browser, so it proves nothing. */
  publicId?: string;
}

/** Sends one message to staff; false when it could not go (no CONTACT_EMAIL, or the mail server refused it). */
export function createContactService(deps: { mailer: Mailer; to?: string; log?: (line: string) => void }) {
  return {
    async send(m: ContactMessage): Promise<boolean> {
      if (!deps.to) return false;
      const text = [
        `お名前: ${flattenUserText(m.name) ?? "（未記入）"}`,
        `メールアドレス: ${m.email}`,
        ...(m.publicId ? [`プロフィールのID: ${m.publicId}（本人確認はしていません）`] : []),
        "",
        m.message.trim(),
        "",
        "--",
        "お問い合わせフォームから送信されました。このメールに返信すると、上記のメールアドレスに届きます。",
      ].join("\n");
      try {
        await deps.mailer.send({ to: deps.to, replyTo: m.email, subject: `${subjectPrefix("ja")}お問い合わせ`, text });
        return true;
      } catch (err) {
        (deps.log ?? console.error)(`[contact] mail failed: ${mailFailure(err)}`);
        return false;
      }
    },
  };
}

export interface ContactServices extends KitServices {
  contact: ReturnType<typeof createContactService>;
}

export function contactRoutes(getServices: () => ContactServices, opts: RouteOptions) {
  const { plugins, http } = routeKit(getServices, opts);
  return new Elysia({ detail: { tags: ["Contact"] } }).use(plugins).post(
    "/contact",
    async ({ body, set }) => {
      const limited = http.tooMany(set, await getServices().rateLimit.check(AUTH_LIMITS.contactAllDaily, "all"));
      if (limited) return limited;
      if (!(await getServices().contact.send(body))) return fail(set, 503, "contact_unavailable");
      return { ok: true as const };
    },
    {
      rateLimit: { contactIp: "ip" },
      body: t.Object({
        name: t.Optional(t.String({ maxLength: 40 })),
        email: emailSchema,
        message: t.String({ maxLength: 2000, pattern: "\\S" }),
        publicId: t.Optional(t.String({ pattern: "^\\d{8}$" })),
      }),
      detail: { summary: "Mail a visitor's message to staff" },
    },
  );
}
