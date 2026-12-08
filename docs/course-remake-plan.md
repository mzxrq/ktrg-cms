# Course remake and home page: build plan

Approved mock-ups (2026-12-07, user): the design canvas "Home strip mock-up", pages ホーム and コース.
Each stage is its own pull request, merged before the next one starts (never stacked). New Japanese and English
wording is drafted in the PR and reviewed with the user before merge (see the text review sheet).

## Stage 1: a course has its own 公開する (done, #669)

- `routes.published` (boolean). The migration publishes every course that is "ready" today (a published stamp place),
  so the live site does not change on the day it ships; a course made after it starts as 下書き.
- A 下書き course stays in the list as 準備中 (name only), and its waypoints are hidden from everyone: course page, map,
  status poll, rallies, stamping, furigana. Admins too: they check a draft in the editor's preview (open question
  "draft preview for admins" stays open).
- `POST /admin/routes/:id/publish` (body: the `updatedAt` the editor saw) and `/unpublish`. Publishing re-checks on the
  server the four required items of the editor's checklist: コース名（日本語）, 説明文（日本語）, a checked line, and at
  least one published stamp waypoint. A course changed since the editor read it is a conflict: only a saved version goes
  live. Audited as `route.publish` / `route.unpublish`. Permission `spot.publish` (editor and admin).
- Admin: the チェック tab ends with a 公開 section (status strip 下書き → 公開中, 公開する / 公開をやめる). 公開する works
  only when the required items are done and nothing is unsaved; it is never in the header (it looked like save).
  The course list shows 下書き for an unpublished course.

## Stage 2: the visitor course page (/routes/[id]) (done, #669)

- Order on a phone: cover, name, facts, notices, description, 地図 + 標高グラフ, 道のり, then folds (歴史・由来,
  コースの動画, アクセス・交通, アドバイス, 出典), footer.
- A sticky bar: ナビ開始 (a link into navigation for this course; needs a deep link that MapScreen reads),
  オフライン, ブックマーク.
- 準備中: photo, name, numbers and the checked line (today: name and one line).

## Stage 3: the enlarged map and ルート再生 (built, feat/enlarged-map)

- One bottom card: stepper, the stop's photo and text, 詳細を見る beside ルート再生.
- Playing: a bar with 標高 m・km, n / N, an elevation strip with the position, 停止, 次のスポット.
- A pause at a stop shows the waypoint's 表示する写真 and 紹介コメント (its 3D再生の設定). Full motion level only, as today.

## Stage 4: the admin course editor, map-first (built, feat/enlarged-map; the old tabbed RouteEditor is gone)

1. The workspace shell: the map fills the screen, side menu 概要 / 経由地 / 文章 / 地図と線 / チェック, the panel shows
   today's fields (moved, not rewritten), click a pin to open its waypoint. Reuses `useRouteDraft`, `CourseMapEditor`,
   `WaypointTypeFields`, `AdminSaveBar` (as `OneMapCourseEditor` does).
2. The phone layout: map on top, a half/full bottom sheet; fine line drawing stays a desktop job.
3. The new-course setup: 名前 → 線 → 最初の経由地, steps 2 and 3 skippable, ends in the workspace.
4. Retire the old tabbed `RouteEditor` once the workspace covers everything.

## Stage 5: the home page (built, feat/enlarged-map; decisions 2026-12-08 in the decisions log)

1. The first-visit order: story first, お知らせ right after it; the four quick buttons leave home.
2. One section with a switch: コース案内 (a line of the real `RoutePill`s, published courses only; unpublished runs fold
   to their first and last number with 準備中) ⇄ 全体マップ (today's `LandingMap`).
3. The admin home editor: reorder (drag and up / down), show / hide, separate orders for はじめての方 and ログイン中,
   お知らせ and 出かける前に locked on (also refused by the server), click-to-edit preview, 最初に表示する画面.
   Open: which sections are locked, whether admins may add new sections, one order for every language.
