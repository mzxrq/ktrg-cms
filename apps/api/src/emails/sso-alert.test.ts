import { describe, expect, test } from "bun:test";
import { buildSsoAlertEmail } from "./sso-alert";

const at = new Date("2026-11-30T05:30:00Z");

describe("buildSsoAlertEmail", () => {
  test("Japanese: connected and disconnected, with the provider's name", () => {
    const on = buildSsoAlertEmail({ to: "a@example.com", locale: "ja", action: "connected", provider: "line", at });
    expect(on.subject).toBe("【葛城修験】LINEアカウントが連携されました");
    expect(on.text).toContain("ご利用のアカウントにLINEアカウントが連携されました。");
    expect(on.text).toContain("心当たりがない場合は");
    expect(on.text).toContain("14:30");
    const off = buildSsoAlertEmail({ to: "a@example.com", locale: "ja", action: "disconnected", provider: "google", at });
    expect(off.subject).toBe("【葛城修験】Googleアカウントの連携が解除されました");
  });

  test("English: connected and disconnected", () => {
    const on = buildSsoAlertEmail({ to: "a@example.com", locale: "en", action: "connected", provider: "apple", at });
    expect(on.subject).toBe("[Katsuragi Shugen] Apple connected to your account");
    expect(on.text).toContain("Apple was connected to your account.");
    expect(on.html).toContain("Apple connected to your account");
    const off = buildSsoAlertEmail({ to: "a@example.com", locale: "en", action: "disconnected", provider: "line", at });
    expect(off.subject).toBe("[Katsuragi Shugen] LINE disconnected from your account");
    expect(off.text).not.toContain("<a ");
  });
});
