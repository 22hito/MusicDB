import type { Metadata } from "next";
import { Logo } from "@/components/shell/logo";
import Link from "@/components/ui/link";
import { getT } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("common.notFound"), robots: { index: false } };
}

export default async function NotFound() {
  const t = await getT();
  const links = [
    { href: "/", label: t("nav.home") },
    { href: "/play", label: t("zones.play") },
    { href: "/afisha", label: t("zones.events") },
    { href: "/learn", label: t("zones.learn") },
    { href: "/search", label: t("common.search") },
  ];
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg p-6 text-center">
      <Logo className="h-14" withText={false} />
      <h1 className="serif-title max-w-xl text-4xl text-balance">{t("errors.notFoundTitle")}</h1>
      <p className="max-w-md text-muted">{t("errors.notFoundText")}</p>
      <nav className="mt-2 flex flex-wrap justify-center gap-2.5">
        {links.map((l, i) => (
          <Link
            key={l.href}
            href={l.href}
            className={
              i === 0
                ? "accent-grad rounded-full px-6 py-3 font-bold"
                : "rounded-full border border-line-strong px-6 py-3 font-semibold hover:border-fg"
            }
          >
            {l.label}
          </Link>
        ))}
      </nav>
    </main>
  );
}
