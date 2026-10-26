import { deleteAccountAction } from "@/app/actions/account";
import { DangerZone } from "@/components/danger-zone";
import { Card, PageHeader } from "@/components/ui";
import { format } from "@/i18n/config";
import { getI18n } from "@/i18n/server";
import { countUpcoming } from "@/lib/account";
import { requireUser } from "@/lib/auth/dal";

export default async function AccountSettingsPage() {
  const { locale, t } = await getI18n();
  const user = await requireUser(locale, `/${locale}/account/settings`);

  // Deleting the account cancels upcoming bookings on both sides.
  const upcoming = await countUpcoming({
    OR: [{ clientId: user.id }, ...(user.professional ? [{ professionalId: user.professional.id }] : [])],
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.account.settingsTitle} />
      <Card>
        <p className="font-semibold">{user.name}</p>
        <p className="text-sm text-muted" dir="ltr">{user.email}</p>
        {user.phone && <p className="text-sm text-muted" dir="ltr">{user.phone}</p>}
      </Card>

      {user.role === "ADMIN" ? (
        <p className="text-sm text-muted">{t.danger.adminNote}</p>
      ) : (
        <DangerZone
          locale={locale}
          action={deleteAccountAction}
          title={t.danger.deleteTitle}
          text={user.professional ? `${t.danger.deleteText} ${t.danger.deleteTextPro}` : t.danger.deleteText}
          consequence={upcoming > 0 ? format(t.danger.upcomingCancelled, { count: upcoming }) : undefined}
          confirmLabel={t.danger.deleteConfirm}
          passwordLabel={t.danger.passwordLabel}
          understandLabel={t.danger.understand}
        />
      )}
    </div>
  );
}
