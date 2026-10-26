"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";

/**
 * "My bookings" | "Client bookings" switch (client side | professional side) for accounts that have both sides.
 * The active side follows the URL: anything under /{locale}/pro is the professional side.
 */
export function ModeSwitch({ locale, clientLabel, proLabel }: { locale: Locale; clientLabel: string; proLabel: string }) {
  const pathname = usePathname();
  const proActive = pathname === `/${locale}/pro` || pathname.startsWith(`/${locale}/pro/`);
  const items = [
    { href: `/${locale}/account/bookings`, label: clientLabel, active: !proActive },
    { href: `/${locale}/pro`, label: proLabel, active: proActive },
  ];

  return (
    <div className="flex rounded-lg bg-subtle p-0.5 text-sm" role="group">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
            item.active ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
