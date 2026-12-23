"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlarmClock, Info, Loader2, Lock, RotateCcw, Save, Workflow } from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorBanner } from "@/components/admin/error-banner";
import { ListEmpty, ListSkeleton, RefreshButton } from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import {
  buildSlaPatch,
  isSlaFormDirty,
  MAX_LEAD_MINUTES,
  MIN_LEAD_MINUTES,
  missingDeliveryTypes,
  orderSlaSettings,
  parseLeadMinutes,
  SLA_FIELD_DEADLINE,
  SLA_FIELD_TRIGGER,
  SLA_LEAD_FIELDS,
  slaFormFromSetting,
  type LeadProblem,
  type SlaFormValues,
} from "@/features/admin/notifications/sla-rules";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import type { SlaLeadField, SlaReminderSetting } from "@/types/notifications";
import { formatDelayLabel, formatIstDateTime } from "./notifications-shared";

/**
 * Seller deadline reminders: how many minutes before a package's accept-by / pack-by time its
 * seller is reminded, per delivery type. Viewing needs notification.read, saving
 * notification.manage. Values come only from the API; nothing is assumed when a value is off
 * (null), and no deadline is worked out in the browser.
 */
export function SlaRemindersView() {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.slaReminders");
  const tc = useTranslations("notifications.common");
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_MANAGE);

  /** Edited cards only: a draft survives a failed save and a reload until saved or discarded. */
  const [drafts, setDrafts] = React.useState<Record<string, SlaFormValues>>({});
  const [saving, setSaving] = React.useState<string | null>(null);
  const [cardErrors, setCardErrors] = React.useState<Record<string, AdminApiError | null>>({});
  const [fieldErrors, setFieldErrors] = React.useState<
    Record<string, Partial<Record<SlaLeadField, string>>>
  >({});

  const query = useAdminQuery(canRead ? "notifications:sla-reminders" : null, () =>
    notificationsAdminService.listSlaReminders().then((r) => r.data.settings ?? [])
  );

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_READ}
        description={tc("permissionRead")}
      />
    );
  }

  const settings = orderSlaSettings(query.data ?? []);
  const missing = query.data ? missingDeliveryTypes(query.data) : [];
  const firstLoad = !query.data && !query.error;

  const problemText = (problem: LeadProblem) =>
    problem === "zero"
      ? t("problems.zero")
      : problem === "out_of_range"
        ? t("problems.out_of_range", { min: MIN_LEAD_MINUTES, max: MAX_LEAD_MINUTES.toLocaleString("en-IN") })
        : t("problems.not_whole");

  const deliveryLabel = (type: string) =>
    t.has(`deliveryTypes.${type}` as Parameters<typeof t>[0])
      ? t(`deliveryTypes.${type}` as Parameters<typeof t>[0])
      : type;

  const setField = (type: string, saved: SlaReminderSetting, field: SlaLeadField, value: string) => {
    setDrafts((prev) => ({ ...prev, [type]: { ...(prev[type] ?? slaFormFromSetting(saved)), [field]: value } }));
    setFieldErrors((prev) => ({ ...prev, [type]: { ...prev[type], [field]: undefined } }));
  };

  const discard = (type: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[type];
      return next;
    });
    setFieldErrors((prev) => ({ ...prev, [type]: {} }));
    setCardErrors((prev) => ({ ...prev, [type]: null }));
  };

  const save = async (saved: SlaReminderSetting) => {
    const type = saved.deliveryType;
    const form = drafts[type];
    if (!canManage || saving || !form) return;
    setCardErrors((prev) => ({ ...prev, [type]: null }));
    const result = buildSlaPatch(saved, form);
    if (!result.ok) {
      setFieldErrors((prev) => ({
        ...prev,
        [type]: Object.fromEntries(
          Object.entries(result.errors).map(([field, problem]) => [field, problemText(problem as LeadProblem)])
        ),
      }));
      return;
    }
    if (result.changed.length === 0) {
      discard(type);
      return;
    }
    setSaving(type);
    try {
      const res = await notificationsAdminService.saveSlaReminder(type, result.patch);
      query.setData((prev) => prev.map((row) => (row.deliveryType === type ? res.data : row)));
      discard(type);
      toast.success(res.message || t("savedToast", { type: deliveryLabel(type) }));
      // Read back what the server stored.
      query.reload();
    } catch (err) {
      // The draft stays: nothing typed is lost.
      const parsed = parseAdminApiError(err);
      setCardErrors((prev) => ({ ...prev, [type]: parsed }));
      const serverFields: Partial<Record<SlaLeadField, string>> = {};
      for (const e of parsed.errors) {
        if (e?.field && (SLA_LEAD_FIELDS as readonly string[]).includes(e.field)) {
          serverFields[e.field as SlaLeadField] = e.message;
        }
      }
      if (Object.keys(serverFields).length) {
        setFieldErrors((prev) => ({ ...prev, [type]: serverFields }));
      }
    } finally {
      setSaving(null);
    }
  };

  const minutesLabel = (n: number) =>
    formatDelayLabel(n, {
      immediate: t("off"),
      min: (m) => t("minutes", { count: m }),
      hours: (h, m) => t("hoursMinutes", { hours: h, minutes: m }),
    });

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1100px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={t("title")}
        description={t("description")}
        actions={<RefreshButton loading={query.loading && !firstLoad} onClick={query.reload} />}
      />

      {!canManage && user && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("readOnlyNotice")}</span>
        </div>
      )}

      <div className="rounded-xl border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] p-3.5 text-xs text-[var(--admin-info-fg,#0369A1)]">
        <div className="flex items-start gap-2">
          <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <ul className="space-y-1 list-disc pl-3 leading-relaxed">
            <li>{t("noteDeadlines")}</li>
            <li>{t("noteAcceptPack")}</li>
            <li>{t("noteOff", { min: MIN_LEAD_MINUTES, max: MAX_LEAD_MINUTES.toLocaleString("en-IN") })}</li>
            <li>
              {t("noteAutomations")}{" "}
              <Link href="/admin/notifications/automations?audience=SELLER" className="font-semibold underline underline-offset-2">
                {t("openAutomations")}
              </Link>
            </li>
            <li>{t("noteSellerSetting")}</li>
          </ul>
        </div>
      </div>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}

      {firstLoad ? (
        <Card className="py-0">
          <ListSkeleton rows={6} />
        </Card>
      ) : settings.length === 0 && !query.error ? (
        <Card>
          <ListEmpty icon={AlarmClock} title={t("emptyTitle")} description={t("emptyDescription")} />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {settings.map((saved) => {
            const type = saved.deliveryType;
            const form = drafts[type] ?? slaFormFromSetting(saved);
            const dirty = Boolean(drafts[type]) && isSlaFormDirty(saved, form);
            const errors = fieldErrors[type] ?? {};
            const busy = saving === type;
            return (
              <Card key={type} className="border-border/80 py-0 gap-0 shadow-xs">
                <CardHeader className="p-5 pb-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                      <AlarmClock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      {deliveryLabel(type)}
                      <code className="font-mono text-[11px] font-normal text-muted-foreground">{type}</code>
                    </CardTitle>
                    {dirty && <StatusBadge label={t("unsaved")} tone="warning" />}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {saved.updatedAt
                      ? t("updatedAt", { date: formatIstDateTime(saved.updatedAt) })
                      : t("neverSaved")}
                  </p>
                </CardHeader>
                <CardContent className="px-5 pb-5 space-y-4">
                  {cardErrors[type] && <ErrorBanner error={cardErrors[type]!} />}

                  {SLA_LEAD_FIELDS.map((field) => {
                    const id = `sla-${type}-${field}`;
                    const parsed = parseLeadMinutes(form[field]);
                    const liveProblem = parsed.ok ? null : problemText(parsed.problem);
                    const error = errors[field] ?? liveProblem;
                    return (
                      <div key={field} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Label htmlFor={id} className="text-[13px] font-medium text-foreground">
                            {t(`fields.${field}.label`)}
                          </Label>
                          <span className="text-[11px] text-muted-foreground">
                            {parsed.ok
                              ? parsed.value === null
                                ? t("off")
                                : t("beforeDeadline", {
                                    time: minutesLabel(parsed.value),
                                    deadline: SLA_FIELD_DEADLINE[field],
                                  })
                              : null}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            id={id}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            value={form[field]}
                            placeholder={t("offPlaceholder")}
                            disabled={!canManage || busy}
                            onChange={(e) => setField(type, saved, field, e.target.value)}
                            aria-invalid={Boolean(error)}
                            aria-describedby={`${id}-hint`}
                            className="h-9 w-36 tabular-nums"
                          />
                          <span className="text-xs text-muted-foreground">{t("minutesUnit")}</span>
                        </div>
                        <p id={`${id}-hint`} className={error ? "text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]" : "text-xs text-muted-foreground leading-relaxed"}>
                          {error ?? (
                            <>
                              {t(`fields.${field}.hint`)}{" "}
                              <code className="font-mono text-[10px]">{SLA_FIELD_TRIGGER[field]}</code>
                            </>
                          )}
                        </p>
                      </div>
                    );
                  })}

                  {canManage && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!drafts[type] || busy}
                        onClick={() => discard(type)}
                        className="h-9 gap-1.5"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("discard")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!dirty || busy || Boolean(saving)}
                        onClick={() => void save(saved)}
                        className="h-9 gap-1.5"
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {busy ? tc("saving") : t("save")}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}

          {missing.map((type) => (
            <Card key={type} className="border-dashed border-border py-0 gap-0">
              <CardContent className="p-5 text-xs text-muted-foreground flex items-start gap-2">
                <Workflow className="h-4 w-4 shrink-0 mt-px" aria-hidden="true" />
                <span>{t("missingType", { type: deliveryLabel(type) })}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
