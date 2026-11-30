/**
 * "iPhone · Safari" from a browser's user agent, for the device list in settings. Only the device and browser kind are kept,
 * never the user agent itself. Null when neither can be told. (The web app names passkeys the same way: passkeyLabel.)
 */
export function deviceLabel(userAgent: string | undefined): string | null {
  const ua = userAgent ?? "";
  const device = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux|X11/.test(ua)
              ? "Linux"
              : "";
  const browser = /Edg(e|A|iOS)?\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /FxiOS|Firefox/.test(ua)
        ? "Firefox"
        : /Line\//.test(ua)
          ? "LINE"
          : /CriOS|Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "";
  const label = [device, browser].filter(Boolean).join(" · ");
  return label === "" ? null : label;
}
