import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { format } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { categoryName } from "@/lib/format";
import type { ProSearchResult } from "@/lib/queries";
import { Badge } from "./ui";

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const sizes = { md: "size-12 text-base", lg: "size-20 text-2xl" };
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-2xl bg-brand/12 font-semibold text-brand ${sizes[size]}`}>
      {initials(name)}
    </span>
  );
}

export function ProCard({ pro, locale, t }: { pro: ProSearchResult; locale: Locale; t: Dictionary }) {
  return (
    <Link
      href={`/${locale}/p/${pro.slug}`}
      className="group flex gap-4 rounded-2xl border border-line bg-surface p-4 shadow-sm transition hover:border-brand/50 hover:shadow-md"
    >
      <Avatar name={pro.displayName} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate font-semibold text-ink group-hover:text-brand">{pro.displayName}</h3>
          <Badge tone="brand">
            {pro.category.icon} {categoryName(pro.category, locale)}
          </Badge>
        </div>
        {pro.city && <p className="mt-0.5 text-sm text-muted">{pro.city}</p>}
        {pro.bio && <p className="mt-2 line-clamp-2 text-sm text-muted">{pro.bio}</p>}
        <p className="mt-2 text-xs text-muted">{format(t.pro.servicesCount, { count: pro.services.length })}</p>
      </div>
    </Link>
  );
}
