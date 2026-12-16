// Reduces a user agent to three fixed words for the visit statistics, so the user agent itself is never stored.

export interface ClientInfo {
  device: "mobile" | "tablet" | "desktop";
  os: "iOS" | "Android" | "Windows" | "macOS" | "Linux" | "other";
  browser: "Chrome" | "Safari" | "Edge" | "Firefox" | "Samsung Internet" | "LINE" | "other";
}

// First match wins: most browsers also say "Chrome" and "Safari", and Android also says "Linux".
const OS: [RegExp, ClientInfo["os"]][] = [
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh/, "macOS"],
  [/Linux/, "Linux"],
];
const BROWSER: [RegExp, ClientInfo["browser"]][] = [
  [/\bLine\//, "LINE"],
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/OPR\//, "other"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

export function clientInfo(userAgent: string, touch: boolean): ClientInfo {
  let os = OS.find(([re]) => re.test(userAgent))?.[1] ?? "other";
  // An iPad asks for desktop sites as a Mac; no Mac has a touch screen.
  if (os === "macOS" && touch) os = "iOS";
  const tablet = os === "iOS" ? !/iPhone|iPod/.test(userAgent) : os === "Android" && !/Mobile/.test(userAgent);
  return {
    device: tablet ? "tablet" : os === "iOS" || os === "Android" ? "mobile" : "desktop",
    os,
    browser: BROWSER.find(([re]) => re.test(userAgent))?.[1] ?? "other",
  };
}
