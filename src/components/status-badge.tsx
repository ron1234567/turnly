import type { BookingStatus } from "@/generated/prisma/enums";
import type { Dictionary } from "@/i18n/dictionaries";
import { Badge } from "./ui";

const tones = {
  PENDING_PAYMENT: "warning",
  CONFIRMED: "success",
  CANCELLED: "danger",
  COMPLETED: "neutral",
  NO_SHOW: "warning",
} as const;

export function StatusBadge({ status, t }: { status: BookingStatus; t: Dictionary["status"] }) {
  return <Badge tone={tones[status]}>{t[status]}</Badge>;
}
