// Reads Google Analytics 4 numbers for the monthly report (Data API v1beta runReport). The API signs in as a service account
// that is only a Viewer on one GA4 property: it signs a short JWT with the account's private key (RS256, WebCrypto, no
// library), trades it for a 1-hour token with the read-only scope, and asks for the reports. The key never leaves the server.

export interface Ga4Settings {
  propertyId: string;
  clientEmail: string;
  privateKey: string;
}

export interface Ga4Request {
  startDate: string;
  endDate: string;
  dimensions: string[];
  metrics: string[];
  /** Only rows whose dimension starts with this text. */
  beginsWith?: { dimension: string; value: string };
}

/** Each row: the dimension values, then the metric values, as GA4 sends them (text). */
export type Ga4Rows = string[][];

export interface Ga4Client {
  /** Runs the reports with one sign-in; throws Ga4Error when Google says no. */
  run(requests: Ga4Request[]): Promise<Ga4Rows[]>;
}

/** Carries the HTTP status and Google's error code only, never a token or a body. */
export class Ga4Error extends Error {
  constructor(readonly step: "token" | "report", readonly status: number) {
    super(`GA4 ${step} failed (${status})`);
    this.name = "Ga4Error";
  }
}

const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

/** The three settings, or none (the report then says GA4 is not connected). A partial or malformed set is logged by name and left off. */
export function ga4SettingsFrom(env: { GA4_PROPERTY_ID?: string; GA4_CLIENT_EMAIL?: string; GA4_PRIVATE_KEY?: string }, log: (line: string) => void = console.error): Ga4Settings | undefined {
  const { GA4_PROPERTY_ID: propertyId, GA4_CLIENT_EMAIL: clientEmail, GA4_PRIVATE_KEY: privateKey } = env;
  if (!propertyId && !clientEmail && !privateKey) return undefined;
  if (!propertyId || !/^\d+$/.test(propertyId) || !clientEmail || !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(clientEmail) || !privateKey?.includes("PRIVATE KEY")) {
    log("[env] GA4 report is OFF: GA4_PROPERTY_ID (digits), GA4_CLIENT_EMAIL (…iam.gserviceaccount.com) and GA4_PRIVATE_KEY are all needed");
    return undefined;
  }
  return { propertyId, clientEmail, privateKey };
}

/** The signed request for a token (RFC 7523), good for an hour. */
export async function signAssertion(s: Ga4Settings, now: Date): Promise<string> {
  const pem = s.privateKey.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Buffer.from(pem, "base64"), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const iat = Math.floor(now.getTime() / 1000);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: s.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 })}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, Buffer.from(body));
  return `${body}.${Buffer.from(sig).toString("base64url")}`;
}

type GaResponse = { rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[] };

export function createGa4Client(s: Ga4Settings, deps: { fetch?: typeof fetch; now?: () => Date } = {}): Ga4Client {
  const doFetch = deps.fetch ?? fetch;
  const now = deps.now ?? (() => new Date());
  return {
    async run(requests) {
      const assertion = await signAssertion(s, now());
      const tokenRes = await doFetch(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!tokenRes.ok) throw new Ga4Error("token", tokenRes.status);
      const { access_token: token } = (await tokenRes.json()) as { access_token?: string };
      if (!token) throw new Ga4Error("token", 0);
      const url = `https://analyticsdata.googleapis.com/v1beta/properties/${s.propertyId}:runReport`;
      return Promise.all(
        requests.map(async (r) => {
          const res = await doFetch(url, {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
            body: JSON.stringify({
              dateRanges: [{ startDate: r.startDate, endDate: r.endDate }],
              dimensions: r.dimensions.map((name) => ({ name })),
              metrics: r.metrics.map((name) => ({ name })),
              ...(r.beginsWith ? { dimensionFilter: { filter: { fieldName: r.beginsWith.dimension, stringFilter: { matchType: "BEGINS_WITH", value: r.beginsWith.value } } } } : {}),
              limit: 10_000,
            }),
            signal: AbortSignal.timeout(15_000),
          });
          if (!res.ok) throw new Ga4Error("report", res.status);
          const json = (await res.json()) as GaResponse;
          return (json.rows ?? []).map((row) => [...(row.dimensionValues ?? []), ...(row.metricValues ?? [])].map((v) => v.value ?? ""));
        }),
      );
    },
  };
}
