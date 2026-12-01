import type { NextRequest } from "next/server";
import defaultEntries from "@/lib/map-style/gsi-large-text.entries.json";
import type { Entry } from "@/lib/gsi-large-style";
import { getLargeEntries } from "@/lib/site-settings";
import { vectorStyleResponse } from "@/lib/vector-style-response";

// The 「大きい文字」 vector map style: the adjustments an admin uploaded, else the built-in ones (lib/vector-style-response.ts).
export async function GET(request: NextRequest) {
  return vectorStyleResponse(request, (await getLargeEntries()) ?? (defaultEntries as Entry[]), false);
}
