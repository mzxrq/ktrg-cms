import type { Metadata } from "next";
import Link from "next/link";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { initLingui } from "@/i18n/server";
import { adminGet } from "@/lib/admin/admin-fetch";
import { countryName, regionName, shortPath } from "@/lib/admin/visits";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { PrintButton } from "@/components/admin/PrintButton";
import { Donut, MonthLines } from "@/components/admin/ReportCharts";
import { Kpi, RankedRows } from "@/components/admin/VisitCharts";
import type { MonthlyReport, ReportCount } from "@/lib/admin/report";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`月次レポート（管理）`) };
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 break-inside-avoid flex-col gap-4 rounded-3xl bg-surface p-5">
      <h2 className="border-l-4 border-brand pl-3 text-xl font-bold text-accent">{title}</h2>
      {children}
    </section>
  );
}

const MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const i18n = await initLingui();
  const q = await searchParams;
  const asked = q.month && MONTH.test(q.month) ? `?month=${q.month}` : "";
  const { status, body } = await adminGet<{ ok: true; report: MonthlyReport }>(`/reports/monthly${asked}`);
  const r = status === 200 && body?.ok ? body.report : null;

  if (!r) {
    return (
      <p role="alert" className="rounded-3xl bg-surface p-6 text-lg font-bold text-danger">
        {status === 403 ? <Trans>月次レポートは、管理者だけが見られます。</Trans> : <Trans>読み込めませんでした。しばらくしてから、ページを開き直してください。</Trans>}
      </p>
    );
  }

  const empty = i18n._(msg`この期間の記録は、まだありません。`);
  const more = i18n._(msg`もっと見る`);
  const unit = (n: number) => n.toLocaleString();
  const names: Record<string, string> = {
    mobile: i18n._(msg`スマートフォン`), tablet: i18n._(msg`タブレット`), desktop: i18n._(msg`パソコン`), other: i18n._(msg`その他`),
    not_answered: i18n._(msg`未回答`), small_groups: i18n._(msg`少人数の区分（合計）`),
    female: i18n._(msg`女性`), male: i18n._(msg`男性`), unspecified: i18n._(msg`回答しない`),
    under20: i18n._(msg`20歳未満`), "20s": i18n._(msg`20代`), "30s": i18n._(msg`30代`), "40s": i18n._(msg`40代`), "50s": i18n._(msg`50代`), "60s": i18n._(msg`60代`), "70s": i18n._(msg`70代`), "80s": i18n._(msg`80代`), "90plus": i18n._(msg`90歳以上`), "70plus": i18n._(msg`70歳以上`),
    qr_or_sign: i18n._(msg`QRコード・看板`), flyer: i18n._(msg`チラシ`), tourism_site: i18n._(msg`観光サイト`), sns: i18n._(msg`SNS`), search: i18n._(msg`検索`), friend: i18n._(msg`知人から`),
  };
  const slices = (rows: ReportCount[]) => rows.map((c) => ({ key: c.value, label: names[c.value] ?? c.value, n: c.n }));
  const ranked = (rows: ReportCount[]) => {
    const list = slices(rows).map(({ key, label, n }) => ({ key, label, views: n }));
    return list.length ? <RankedRows rows={list} total={list.reduce((s, x) => s + x.views, 0)} unit={unit} more={more} show={10} /> : <p className="text-lg text-muted">{empty}</p>;
  };
  const places = (rows: { key: string; label: string; views: number }[]) => (rows.length ? <RankedRows rows={rows} total={r.summary.visits.now} unit={unit} more={more} show={10} /> : <p className="text-lg text-muted">{empty}</p>);
  const series = (rows: MonthlyReport["pages"]) => (rows.length ? <MonthLines months={r.months} label={i18n._(msg`月ごとの閲覧数`)} lines={rows.slice(0, 5).map((s) => ({ label: s.name.startsWith("/") ? shortPath(s.name) : s.name, values: s.byMonth }))} /> : <p className="text-lg text-muted">{empty}</p>);
  const country = (c: string) => countryName(c, i18n.locale) || i18n._(msg`不明`);
  const region = (c: string, code: string) => regionName(c, code) || i18n._(msg`不明`);
  const before = (n: number) => i18n._(msg`前月 ${n.toLocaleString()}`);
  const today = r.months[r.months.length - 1]!;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <AdminPageHeader title={<Trans>月次レポート {r.month}</Trans>} intro={i18n._(msg`1か月の利用状況です。月は日本時間で数えます。端末、OS、ブラウザ、初めてかどうかは、記録を始めた日からの数字です。`)}>
        <div className="flex flex-wrap gap-2 print:hidden">
          <PrintButton label={i18n._(msg`印刷・PDFで保存`)} />
          <Link href="/admin/report/settings" className="tap-target inline-flex items-center rounded-full border border-line px-5 text-base font-bold hover:bg-surface">
            <Trans>メールの設定</Trans>
          </Link>
        </div>
      </AdminPageHeader>

      <form method="get" className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 text-base font-bold">
          <Trans>月</Trans>
          <input type="month" name="month" defaultValue={r.month} className="tap-target rounded-full border border-line bg-paper px-3 text-lg font-normal" />
        </label>
        <button type="submit" className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper">
          <Trans>表示する</Trans>
        </button>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={i18n._(msg`登録している人`)} value={r.summary.users.toLocaleString()} />
        <Kpi label={i18n._(msg`新しく登録した人`)} value={r.summary.newUsers.now.toLocaleString()} note={before(r.summary.newUsers.before)} />
        <Kpi label={i18n._(msg`閲覧数`)} value={r.summary.visits.now.toLocaleString()} note={before(r.summary.visits.before)} />
        <Kpi label={i18n._(msg`スタンプ`)} value={r.summary.stamps.now.toLocaleString()} note={before(r.summary.stamps.before)} />
      </div>

      <Block title={i18n._(msg`初めての訪問と、2回目以降の訪問`)}>
        <MonthLines months={r.months} label={i18n._(msg`初めての訪問と、2回目以降の訪問`)} lines={[{ label: i18n._(msg`初めて`), values: r.visitorsByMonth.map((m) => m.new) }, { label: i18n._(msg`2回目以降`), values: r.visitorsByMonth.map((m) => m.repeat) }]} />
      </Block>

      <div className="grid gap-6 lg:grid-cols-2">
        <Block title={i18n._(msg`端末`)}><Donut rows={slices(r.devices)} label={i18n._(msg`端末`)} empty={empty} /></Block>
        <Block title="OS"><Donut rows={slices(r.os)} label="OS" empty={empty} /></Block>
        <Block title={i18n._(msg`ブラウザ`)}>{ranked(r.browsers)}</Block>
        <Block title={i18n._(msg`国`)}>{places(r.countries.map((x) => ({ key: x.country, label: country(x.country), views: x.views })))}</Block>
        <Block title={i18n._(msg`地域（日本は都道府県）`)}>{places(r.regions.map((x) => ({ key: `${x.country}/${x.region}`, label: `${country(x.country)} ${region(x.country, x.region)}`, views: x.views })))}</Block>
        <Block title={i18n._(msg`市・町`)}>{places(r.cities.map((x) => ({ key: `${x.country}/${x.region}/${x.city}`, label: `${x.city}（${region(x.country, x.region)}）`, views: x.views })))}</Block>
      </div>

      <Block title={i18n._(msg`よく見られたページ（月ごと）`)}>{series(r.pages)}</Block>
      <Block title={i18n._(msg`よく見られたコース（月ごと）`)}>{series(r.courses)}</Block>
      <Block title={i18n._(msg`よく見られた場所（月ごと）`)}>{series(r.spots)}</Block>

      <div className="grid gap-6 lg:grid-cols-2">
        <Block title={i18n._(msg`登録している人の年代`)}>{ranked(r.ageRanges)}</Block>
        <Block title={i18n._(msg`登録している人の性別`)}><Donut rows={slices(r.genders)} label={i18n._(msg`登録している人の性別`)} empty={empty} /></Block>
        <Block title={i18n._(msg`登録した年`)}>{ranked(r.signupYears)}</Block>
        <Block title={i18n._(msg`このサイトを知ったきっかけ`)}>{ranked(r.foundVia)}</Block>
      </div>

      <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5 print:hidden">
        <h2 className="border-l-4 border-brand pl-3 text-xl font-bold text-accent"><Trans>元のデータを書き出す（CSV）</Trans></h2>
        <p className="text-base text-muted"><Trans>ページが開かれた記録を、1行ずつダウンロードします。書き出したことは変更履歴に残ります。取り扱いに注意してください。</Trans></p>
        <form method="get" action="/api/v1/admin/reports/visits.csv" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-base font-bold">
            <Trans>はじめの日</Trans>
            <input type="date" name="from" required defaultValue={`${today}-01`} className="tap-target rounded-full border border-line bg-paper px-3 text-lg font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-base font-bold">
            <Trans>終わりの日</Trans>
            <input type="date" name="to" required defaultValue={new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5)), 0)).toISOString().slice(0, 10)} className="tap-target rounded-full border border-line bg-paper px-3 text-lg font-normal" />
          </label>
          <button type="submit" className="tap-target rounded-full bg-ink px-6 text-lg font-bold text-paper">
            <Trans>CSVをダウンロード</Trans>
          </button>
        </form>
      </section>
    </div>
  );
}
