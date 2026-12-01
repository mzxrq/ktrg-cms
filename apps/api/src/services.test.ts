import { createMemoryPhotoDetailsStore } from "./uploads/photo-details";
import { createMemoryDashboardStore } from "./dashboard/dashboard";
import { describe, expect, test } from "bun:test";
import { createMemoryAuditWriter } from "./audit/audit-log";
import { createMemoryOtpStore } from "./auth/otp-memory-store";
import { createMemoryPasskeyStore } from "./auth/passkey-memory-store";
import { createMemoryPasswordStore } from "./auth/password-memory-store";
import { createMemorySsoStore } from "./auth/sso-memory-store";
import { createMemoryRateLimitStore } from "./auth/rate-limit-memory-store";
import { createMemorySessionStore } from "./auth/session-memory-store";
import { createMemoryVisitStore } from "./visits/visits";
import { createMemorySiteSettingsStore } from "./site-settings/site-settings";
import { createMemoryPlaceStore } from "./places/place-directory";
import { createMemoryAuthorStore } from "./posts/author-list";
import { createMemoryTagStore } from "./posts/tag-list";
import { createMemoryCommentStore } from "./posts/comments";
import { createMemoryFuriganaStore } from "./furigana/furigana-words";
import { createMemoryBannerStore } from "./banners/banner-list";
import { memoryReader } from "./admin-lists/list-memory-store";
import { createMemoryContentStore } from "./content/content-memory-store";
import { createMemoryMeStore } from "./me/me-memory-store";
import { createMemoryNoticeStore } from "./notices/notice-memory-store";
import { createMemoryPostStore } from "./posts/post-list";
import { createMemoryRallyAdminStore } from "./rallies/rally-admin-memory-store";
import { createMemoryStampStore } from "./stamps/stamp-memory-store";
import { createServices } from "./services";
import { createMemoryUserListStore } from "./users/user-list";

function build(photoHosts?: string[]) {
  const { store: otp, users } = createMemoryOtpStore();
  const audit = createMemoryAuditWriter();
  const stampMem = createMemoryStampStore(audit.writer);
  return createServices({
    stores: {
      otp,
      session: createMemorySessionStore(users).store,
      rateLimit: createMemoryRateLimitStore().store,
      passkeys: createMemoryPasskeyStore(users).store,
      passwords: createMemoryPasswordStore(users).store,
      sso: createMemorySsoStore(users).store,
      me: createMemoryMeStore(users).store,
      content: createMemoryContentStore(audit.writer).store,
      rallyAdmin: createMemoryRallyAdminStore(audit.writer).store,
      photoDetails: createMemoryPhotoDetailsStore().store,
      stamps: stampMem.store,
      stampList: stampMem.listStore,
      notices: createMemoryNoticeStore(audit.writer).store,
    posts: createMemoryPostStore(audit.writer).store,
      banners: createMemoryBannerStore(audit.writer).store,
      furigana: createMemoryFuriganaStore(audit.writer).store,
      comments: createMemoryCommentStore(audit.writer).store,
      authors: createMemoryAuthorStore(audit.writer).store,
      tags: createMemoryTagStore(audit.writer).store,
      places: createMemoryPlaceStore(audit.writer).store,
      siteSettings: createMemorySiteSettingsStore(audit.writer),
      visits: createMemoryVisitStore(),
      dashboard: createMemoryDashboardStore(),
      auditList: memoryReader(new Map()),
      placeList: memoryReader(new Map()),
      userList: createMemoryUserListStore(audit.writer).store,
    },
    audit: audit.writer,
    mailer: { async send() {} },
    secret: "services-test-secret-services-test-0",
    passkey: { rpName: "KTRG", rpId: "example.com", origin: "https://example.com" },
    photoHosts,
  });
}

describe("createServices", () => {
  test("PHOTO_HOSTS reaches the content service: another host is refused, a listed one passes", async () => {
    const admin = "11111111-1111-4111-8111-111111111111";
    const limited = build(["photos.example.com"]);
    expect(await limited.content.createRoute(admin, { nameJa: "甲山", photoUrl: "https://elsewhere.example/a.jpg" })).toEqual({ ok: false, reason: "invalid_photo_url" });
    expect((await limited.content.createRoute(admin, { nameJa: "甲山", photoUrl: "https://photos.example.com/a.jpg" })).ok).toBe(true);
    expect((await build().content.createRoute(admin, { nameJa: "甲山", photoUrl: "https://elsewhere.example/a.jpg" })).ok).toBe(true);
  });

  test("PHOTO_HOSTS also applies to banner photos", async () => {
    const admin = "11111111-1111-4111-8111-111111111111";
    const banner = (imageUrl: string) => ({ imageUrl, altJa: "朝日", altEn: null, sortOrder: 0, published: false });
    const limited = build(["photos.example.com"]);
    expect(await limited.banners.create(admin, banner("https://elsewhere.example/a.jpg"))).toEqual({ ok: false, reason: "invalid_photo_url" });
    expect((await limited.banners.create(admin, banner("https://photos.example.com/a.jpg"))).ok).toBe(true);
    expect((await build().banners.create(admin, banner("https://elsewhere.example/a.jpg"))).ok).toBe(true);
  });
});
