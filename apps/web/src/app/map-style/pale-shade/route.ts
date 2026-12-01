import type { NextRequest } from "next/server";
import entries from "@/lib/map-style/gsi-pale-shade.entries.json";
import type { Entry } from "@/lib/gsi-large-style";
import { vectorStyleResponse } from "@/lib/vector-style-response";

// The 「淡色地図+陰影」 vector map style: GSI's pale style from the editor file (map-style/gsi-pale-shade.source.json), with
// the hillshade always drawn (lib/vector-style-response.ts).
export function GET(request: NextRequest) {
  return vectorStyleResponse(request, entries as Entry[], true);
}
