import { expect, test } from "bun:test";
import { clientInfo } from "./client-info";

const webkit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const blink = "AppleWebKit/537.36 (KHTML, like Gecko)";
const mac = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${webkit} Version/18.0 Safari/605.1.15`;
const win = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${blink} Chrome/131.0.0.0 Safari/537.36`;

test.each([
  ["iPhone Safari", `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${webkit} Version/18.0 Mobile/15E148 Safari/604.1`, true, "mobile", "iOS", "Safari"],
  ["iPhone Chrome", `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${webkit} CriOS/131.0 Mobile/15E148 Safari/604.1`, true, "mobile", "iOS", "Chrome"],
  ["iPhone LINE", `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ${webkit} Mobile/15E148 Safari Line/14.19.0`, true, "mobile", "iOS", "LINE"],
  ["iPad as desktop Safari", mac, true, "tablet", "iOS", "Safari"],
  ["Mac Safari", mac, false, "desktop", "macOS", "Safari"],
  ["Android phone", `Mozilla/5.0 (Linux; Android 10; K) ${blink} Chrome/131.0.0.0 Mobile Safari/537.36`, true, "mobile", "Android", "Chrome"],
  ["Android tablet", `Mozilla/5.0 (Linux; Android 10; K) ${blink} Chrome/131.0.0.0 Safari/537.36`, true, "tablet", "Android", "Chrome"],
  ["Samsung", `Mozilla/5.0 (Linux; Android 10; K) ${blink} SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36`, true, "mobile", "Android", "Samsung Internet"],
  ["Windows Chrome", win, false, "desktop", "Windows", "Chrome"],
  ["Windows touch laptop", win, true, "desktop", "Windows", "Chrome"],
  ["Windows Edge", `${win} Edg/131.0.0.0`, false, "desktop", "Windows", "Edge"],
  ["Linux Firefox", "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", false, "desktop", "Linux", "Firefox"],
  ["nothing", "", false, "desktop", "other", "other"],
] as const)("%s", (_name, agent, touch, device, os, browser) => {
  expect(clientInfo(agent, touch)).toEqual({ device, os, browser });
});
