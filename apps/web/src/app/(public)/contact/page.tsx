import type { Metadata } from "next";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ContactForm } from "@/components/ContactForm";
import { getViewer } from "@/lib/viewer";
import { initLingui } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const i18n = await initLingui();
  return { title: i18n._(msg`お問い合わせ`) };
}

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  await initLingui();
  const viewer = await getViewer(searchParams);
  return (
    <div className="page-narrow flex flex-col gap-6 px-4 pt-2">
      <h1 className="font-serif text-3xl font-bold leading-snug text-accent">
        <Trans>お問い合わせ</Trans>
      </h1>
      <ContactForm name={viewer.name} email={viewer.email} publicId={viewer.publicId} />
    </div>
  );
}
