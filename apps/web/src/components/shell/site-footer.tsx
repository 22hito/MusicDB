"use client";
import { openBugDialog } from "@/components/bug-dialog";
import Link from "@/components/ui/link";
import { useT } from "@/lib/i18n";

/** Службові посилання внизу головної та сторінки «Про N'Owl». */
export function SiteFooter() {
  const t = useT();
  const link = "py-2 hover:text-fg";
  return (
    <footer className="flex flex-wrap gap-x-6 border-t border-line pt-4 text-[14px] text-muted">
      <Link href="/about" className={link}>
        {t("nav.about")}
      </Link>
      <button type="button" onClick={openBugDialog} className={link}>
        {t("nav.bug")}
      </button>
      <Link href="/legal/terms" className={link}>
        {t("meta.termsShort")}
      </Link>
      <Link href="/legal/privacy" className={link}>
        {t("meta.privacyShort")}
      </Link>
    </footer>
  );
}
