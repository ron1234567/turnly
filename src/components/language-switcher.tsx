"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { LOCALE_COOKIE, type Locale } from "@/i18n/config";

/** Links to the same page in the other language and remembers the choice. */
export function LanguageSwitcher({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const target: Locale = locale === "en" ? "he" : "en";
  const rest = pathname.split("/").slice(2).join("/");
  const href = `/${target}${rest ? `/${rest}` : ""}${search ? `?${search}` : ""}`;

  return (
    <a
      href={href}
      lang={target}
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${target}; path=/; max-age=31536000; samesite=lax`;
      }}
      className="rounded-lg px-2.5 py-1.5 text-sm text-muted hover:bg-subtle hover:text-ink"
    >
      {label}
    </a>
  );
}
