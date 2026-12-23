"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Lock,
  Pencil,
  Plus,
  Store,
  Trash2,
  Users,
  Workflow,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, FormField, SwitchField } from "@/components/admin/form-dialog";
import {
  FilterSelect,
  ListEmpty,
  ListSkeleton,
  RefreshButton,
} from "@/components/admin/list-kit";
import { AdminPageHeader } from "@/components/admin/page-header";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { StatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUser } from "@/context/UserContext";
import { notificationsAdminService } from "@/features/admin/notifications/api.service";
import {
  buildAutomationBody,
  classifyNotificationLink,
  DELAY_PRESETS,
  delayPolicy,
  isSlaTrigger,
  linkAudienceMismatch,
  MAX_DELAY_MINUTES,
  MIN_CART_DELAY_MINUTES,
  sellerRecipients,
  variablesMissingForTrigger,
  type AutomationFormProblem,
} from "@/features/admin/notifications/notification-rules";
import { isOtpRestrictedTemplate } from "@/features/admin/notifications/otp-policy";
import { useAdminQuery } from "@/hooks/use-admin-query";
import {
  clientValidationError,
  notifyAdminApiError,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type {
  NotificationAutomation,
  NotificationChannel,
  NotificationTemplate,
  NotificationTrigger,
  TemplateRef,
} from "@/types/notifications";
import { ChannelBadge, formatDelayLabel, formatIstDateTime } from "./notifications-shared";

const NO_TEMPLATE = "__none__";
const CHANNELS: NotificationChannel[] = ["SMS", "EMAIL", "PUSH"];
const SLOT_FIELD = {
  SMS: "smsTemplateId",
  EMAIL: "emailTemplateId",
  PUSH: "pushTemplateId",
} as const;
/** Known audiences first, in this order; anything new the backend adds follows. */
const AUDIENCE_ORDER = ["SELLER", "CUSTOMER"];
const RIDER_TAB = "RIDER";
const OTHER_TAB = "__other__";
const RIDER_TEMPLATE_CODE = "rider_trip_assigned";
const SLA_REMINDERS_HREF = "/admin/notifications/sla-reminders";

type DialogState =
  | { kind: "create"; trigger?: string }
  | { kind: "edit"; automation: NotificationAutomation }
  | { kind: "delete"; automation: NotificationAutomation };

/** The audience of an automation: its trigger's, or the SELLER_ prefix for triggers no longer listed. */
function audienceOf(auto: NotificationAutomation, triggerMap: Map<string, NotificationTrigger>) {
  const tr = triggerMap.get(auto.trigger);
  if (tr) return tr.audience;
  return auto.trigger.startsWith("SELLER_") ? "SELLER" : OTHER_TAB;
}

export function AutomationsView() {
  const tn = useTranslations("notifications");
  const t = useTranslations("notifications.automations");
  const tc = useTranslations("notifications.common");
  const { user } = useUser();
  const searchParams = useSearchParams();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.NOTIFICATION_MANAGE);

  const [audienceTab, setAudienceTab] = React.useState(
    () => searchParams?.get("audience")?.toUpperCase() || "SELLER"
  );
  const [triggerFilter, setTriggerFilter] = React.useState("");
  const [activeFilter, setActiveFilter] = React.useState("");
  const [dialog, setDialog] = React.useState<DialogState | null>(null);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [cardErrors, setCardErrors] = React.useState<Record<string, AdminApiError | null>>({});

  const isActiveParam =
    activeFilter === "true" ? true : activeFilter === "false" ? false : undefined;

  const query = useAdminQuery(
    canRead ? `notifications:automations:${activeFilter}` : null,
    () =>
      notificationsAdminService
        .listAutomations({ isActive: isActiveParam })
        .then((r) => r.data.automations ?? [])
  );

  const triggersQuery = useAdminQuery(canRead ? "notifications:triggers" : null, () =>
    notificationsAdminService.listTriggers().then((r) => r.data.triggers ?? [])
  );

  const templatesQuery = useAdminQuery(
    canRead && canManage ? "notifications:templates:all-for-automations" : null,
    () =>
      // All templates: the form offers only those that are not OTP-restricted, and uses the full
      // list to refuse a stored (legacy) OTP template instead of re-saving it.
      notificationsAdminService.listAllTemplates()
  );

  const riderTemplateQuery = useAdminQuery(
    canRead && audienceTab === RIDER_TAB ? "notifications:templates:rider-trip" : null,
    () =>
      notificationsAdminService
        .listTemplates({ channel: "PUSH", q: RIDER_TEMPLATE_CODE, limit: 10 })
        .then((r) => r.items.find((tpl) => tpl.code === RIDER_TEMPLATE_CODE) ?? null)
  );

  const triggers = React.useMemo(() => triggersQuery.data ?? [], [triggersQuery.data]);
  const triggerMap = React.useMemo(
    () => new Map(triggers.map((tr) => [tr.key, tr])),
    [triggers]
  );
  const automations = React.useMemo(() => query.data ?? [], [query.data]);

  /** Tabs: every audience the backend lists, then Rider (system push), then unknown triggers. */
  const audiences = React.useMemo(() => {
    const fromTriggers = [...new Set(triggers.map((tr) => tr.audience))];
    const ordered = [
      ...AUDIENCE_ORDER.filter((a) => fromTriggers.includes(a) || triggers.length === 0),
      ...fromTriggers.filter((a) => !AUDIENCE_ORDER.includes(a) && a !== RIDER_TAB),
      RIDER_TAB,
    ];
    if (automations.some((a) => audienceOf(a, triggerMap) === OTHER_TAB)) ordered.push(OTHER_TAB);
    return ordered;
  }, [triggers, automations, triggerMap]);

  const audienceLabel = React.useCallback(
    (aud: string) =>
      aud === "SELLER"
        ? t("tabSeller")
        : aud === "CUSTOMER"
          ? t("tabCustomer")
          : aud === RIDER_TAB
            ? t("tabRider")
            : aud === OTHER_TAB
              ? t("tabOther")
              : aud,
    [t]
  );

  if (user && !canRead) {
    return (
      <PermissionRequiredCard
        permission={ADMIN_PERMISSIONS.NOTIFICATION_READ}
        description={tc("permissionRead")}
      />
    );
  }

  const handleToggle = async (auto: NotificationAutomation, nextActive: boolean) => {
    if (!canManage || togglingId) return;
    setTogglingId(auto.id);
    setCardErrors((prev) => ({ ...prev, [auto.id]: null }));
    try {
      const res = await notificationsAdminService.updateAutomation(auto.id, {
        isActive: nextActive,
      });
      query.setData((prev) => prev.map((item) => (item.id === auto.id ? res.data : item)));
      toast.success(res.message || (nextActive ? t("enabledToast") : t("disabledToast")));
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setCardErrors((prev) => ({ ...prev, [auto.id]: parsed }));
      notifyAdminApiError(parsed);
    } finally {
      setTogglingId(null);
    }
  };

  const currentTab = audiences.includes(audienceTab) ? audienceTab : audiences[0];
  const tabTriggers = triggers.filter((tr) => tr.audience === currentTab);
  const tabAutomations = automations.filter((a) => audienceOf(a, triggerMap) === currentTab);
  const visibleTriggers = triggerFilter
    ? tabTriggers.filter((tr) => tr.key === triggerFilter)
    : tabTriggers;
  const orphanTriggers = [
    ...new Set(
      tabAutomations.filter((a) => !triggerMap.has(a.trigger)).map((a) => a.trigger)
    ),
  ].filter((key) => !triggerFilter || key === triggerFilter);

  const firstLoad = (!query.data && !query.error) || (!triggersQuery.data && !triggersQuery.error);

  const renderAutomationCard = (auto: NotificationAutomation) => {
    const err = cardErrors[auto.id];
    const aud = audienceOf(auto, triggerMap);
    return (
      <Card key={auto.id} className="border-border/80 py-0 gap-0 shadow-xs">
        <CardHeader className="p-4 pb-3 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-sm font-semibold flex flex-wrap items-center gap-2">
                <span className="wrap-anywhere">{auto.name}</span>
                <StatusBadge
                  label={auto.isActive ? tc("active") : tc("inactive")}
                  tone={auto.isActive ? "success" : "neutral"}
                />
              </CardTitle>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {isSlaTrigger(auto.trigger) ? (
                  <Link
                    href={SLA_REMINDERS_HREF}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {t("slaTimingLink")}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatDelayLabel(auto.delayMinutes, {
                      immediate: t("delayImmediate"),
                      min: (m) => t("delayMinutes", { count: m }),
                      hours: (h, m) => t("delayHours", { hours: h, minutes: m }),
                    })}
                  </span>
                )}
                <span>
                  {auto.activatedAt
                    ? t("activatedFrom", { date: formatIstDateTime(auto.activatedAt) })
                    : t("neverActivated")}
                </span>
              </div>
            </div>
            <Switch
              aria-label={`${auto.name} ${t("isActiveLabel")}`}
              checked={auto.isActive}
              disabled={!canManage || togglingId === auto.id}
              onCheckedChange={(next) => void handleToggle(auto, next)}
            />
          </div>

          {err && <ErrorBanner error={err} />}

          {[auto.smsTemplate, auto.emailTemplate, auto.pushTemplate].some((tpl) => tpl?.category === "OTP") && (
            <div
              role="alert"
              className="flex items-start gap-1.5 rounded-lg border border-[var(--admin-danger-border,#F5BCBC)] bg-[var(--admin-danger-bg,#FEF2F2)] p-2.5 text-xs text-[var(--admin-danger-fg,#B91C1C)]"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
              <span>{t("legacyOtpWarning")}</span>
            </div>
          )}

          {auto.warnings.length > 0 && (
            <div className="rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] p-2.5 text-xs text-[var(--admin-warning-fg,#8A5300)] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t("warningsTitle")}</span>
              </div>
              <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
                {auto.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </CardHeader>

        <CardContent className="px-4 pb-4 pt-0 space-y-3">
          {/* Delivery channels: template per channel and who it reaches */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">{t("deliveryLabel")}</p>
            <div className="grid gap-1.5 text-xs rounded-lg bg-muted/40 p-2.5">
              {CHANNELS.map((channel) => (
                <TemplateSlotRow
                  key={channel}
                  channel={channel}
                  template={
                    channel === "SMS"
                      ? auto.smsTemplate
                      : channel === "EMAIL"
                        ? auto.emailTemplate
                        : auto.pushTemplate
                  }
                  noneLabel={t("noTemplate")}
                  offLabel={tc("inactive")}
                  recipientLabel={
                    aud === "SELLER" || aud === "CUSTOMER"
                      ? t(`deliveryTo.${aud}.${channel}`)
                      : null
                  }
                />
              ))}
            </div>
          </div>

          {/* Last 30 days counts */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">{tc("last30Days")}</p>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <CountPill label={tc("sent")} value={auto.last30Days.sent} tone="success" />
              <CountPill label={tc("pending")} value={auto.last30Days.pending} tone="warning" />
              <CountPill label={tc("failed")} value={auto.last30Days.failed} tone="danger" />
              <CountPill label={tc("notSent")} value={auto.last30Days.notSent} tone="neutral" />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground px-2"
            >
              <Link href={`/admin/notifications/messages?automationId=${auto.id}`}>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                {t("viewLogs")}
              </Link>
            </Button>

            {canManage && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDialog({ kind: "edit", automation: auto })}
                  className="h-8 gap-1 rounded-lg text-xs"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  {tc("edit")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setDialog({ kind: "delete", automation: auto })}
                  aria-label={`${tc("delete")} ${auto.name}`}
                  className="h-8 w-8 p-0 text-[var(--admin-danger-fg,#B91C1C)] hover:bg-[var(--admin-danger-bg,#FEF2F2)] hover:text-[var(--admin-danger-fg,#B91C1C)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
      <AdminPageHeader
        eyebrow={tn("eyebrow")}
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <RefreshButton
              loading={query.loading && !firstLoad}
              onClick={() => {
                query.reload();
                triggersQuery.reload();
              }}
            />
            {canManage && (
              <Button
                type="button"
                size="sm"
                onClick={() => setDialog({ kind: "create" })}
                className="h-9 gap-1.5 rounded-lg"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("newAutomation")}
              </Button>
            )}
          </>
        }
      />

      {!canManage && user && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{tc("readOnlyNote")}</span>
        </div>
      )}

      {/* Key operational notes */}
      <div className="rounded-xl border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] p-3.5 text-xs text-[var(--admin-info-fg,#0369A1)] space-y-1.5">
        <div className="flex items-start gap-2">
          <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <ul className="space-y-1 list-disc pl-3 leading-relaxed">
            <li>{t("noteActivatedFromNow")}</li>
            <li>{t("noteSellerRecipients")}</li>
            <li>{t("noteCartDelay")}</li>
          </ul>
        </div>
      </div>

      {/* Audience tabs + filters */}
      <Card className="border-border/80 py-0 gap-0 shadow-xs">
        <CardContent className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={currentTab}
            onValueChange={(v) => {
              setAudienceTab(v);
              setTriggerFilter("");
            }}
          >
            <TabsList className="h-auto flex-wrap">
              {audiences.map((aud) => {
                const items = automations.filter((a) => audienceOf(a, triggerMap) === aud);
                const on = items.filter((a) => a.isActive).length;
                const Icon = aud === "SELLER" ? Store : aud === RIDER_TAB ? Bike : Users;
                return (
                  <TabsTrigger key={aud} value={aud} className="gap-1.5 text-xs sm:text-sm">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {audienceLabel(aud)}
                    {aud !== RIDER_TAB && (
                      <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground">
                        {t("countActive", { active: on, total: items.length })}
                      </span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          {currentTab !== RIDER_TAB && (
            <div className="flex flex-wrap items-center gap-2">
              {tabTriggers.length > 0 && (
                <FilterSelect
                  value={triggerFilter}
                  onChange={setTriggerFilter}
                  allLabel={t("allTriggers")}
                  ariaLabel={t("triggerLabel")}
                  className="sm:w-[220px]"
                  options={tabTriggers.map((tr) => ({ value: tr.key, label: tr.label }))}
                />
              )}
              <FilterSelect
                value={activeFilter}
                onChange={setActiveFilter}
                allLabel={t("allStatuses")}
                ariaLabel={tc("status")}
                className="sm:w-[140px]"
                options={[
                  { value: "true", label: tc("active") },
                  { value: "false", label: tc("inactive") },
                ]}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      {triggersQuery.error && (
        <ErrorBanner error={triggersQuery.error} onRetry={triggersQuery.reload} />
      )}

      {firstLoad ? (
        <Card className="py-0">
          <ListSkeleton rows={6} />
        </Card>
      ) : currentTab === RIDER_TAB ? (
        <RiderPanel
          template={riderTemplateQuery.data ?? null}
          loading={riderTemplateQuery.loading}
          error={riderTemplateQuery.error}
          onRetry={riderTemplateQuery.reload}
        />
      ) : (
        <div className="space-y-6">
          {(currentTab === "SELLER" || currentTab === "CUSTOMER") && (
            <p className="text-xs text-muted-foreground leading-relaxed">
              {t(`audienceNote.${currentTab}`)}
            </p>
          )}

          {visibleTriggers.length === 0 && orphanTriggers.length === 0 && (
            <Card>
              <ListEmpty
                icon={Workflow}
                title={t("emptyTitle")}
                description={t("noTriggersForAudience")}
              />
            </Card>
          )}

          {visibleTriggers.map((tr) => {
            const items = tabAutomations.filter((a) => a.trigger === tr.key);
            // With a status filter on, a trigger without matching automations says nothing useful.
            if (activeFilter && items.length === 0) return null;
            return (
              <section key={tr.key} className="space-y-2.5" aria-labelledby={`trigger-${tr.key}`}>
                <TriggerHeader trigger={tr} />
                {items.length > 0 ? (
                  <div className="grid gap-3 lg:grid-cols-2">{items.map(renderAutomationCard)}</div>
                ) : (
                  <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-muted-foreground">{t("triggerNoAutomation")}</p>
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ kind: "create", trigger: tr.key })}
                        className="h-8 gap-1 self-start text-xs sm:self-auto"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("createForTrigger")}
                      </Button>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {orphanTriggers.map((key) => {
            const items = tabAutomations.filter((a) => a.trigger === key);
            return (
              <section key={key} className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    {items[0]?.triggerLabel ?? key}
                  </h3>
                  <code className="text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                    {key}
                  </code>
                  <StatusBadge label={t("unknownTrigger")} tone="warning" />
                </div>
                <div className="grid gap-3 lg:grid-cols-2">{items.map(renderAutomationCard)}</div>
              </section>
            );
          })}
        </div>
      )}

      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <AutomationFormDialog
          automation={dialog.kind === "edit" ? dialog.automation : null}
          initialTrigger={
            dialog.kind === "create"
              ? (dialog.trigger ??
                (currentTab !== RIDER_TAB ? tabTriggers[0]?.key : undefined))
              : undefined
          }
          triggers={triggers}
          templates={templatesQuery.data ?? []}
          templatesError={templatesQuery.error}
          audienceLabel={audienceLabel}
          onClose={() => setDialog(null)}
          onSaved={query.reload}
        />
      )}

      {dialog?.kind === "delete" && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDialog(null)}
          title={t("deleteTitle", { name: dialog.automation.name })}
          description={t("deleteDescription")}
          submitLabel={tc("delete")}
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const res = await notificationsAdminService.deleteAutomation(dialog.automation.id);
            toast.success(res.message || t("deletedToast"));
            query.reload();
          }}
        />
      )}
    </div>
  );
}

function TriggerHeader({ trigger }: { trigger: NotificationTrigger }) {
  const t = useTranslations("notifications.automations");
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`trigger-${trigger.key}`} className="text-sm font-semibold text-foreground">
          {trigger.label}
        </h3>
        <code className="text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
          {trigger.key}
        </code>
      </div>
      {trigger.description && (
        <p className="text-xs text-muted-foreground leading-relaxed">{trigger.description}</p>
      )}
      <TriggerFacts trigger={trigger} />
      <VariableChips trigger={trigger} label={t("variablesLabel")} />
    </div>
  );
}

/**
 * What the trigger definition says about delivery: for SELLER triggers who receives it (the owner
 * always, plus logins with `sellerPermission`) and which store setting can stop it (`preference`);
 * for the deadline triggers, that timing comes from SLA reminders.
 */
function TriggerFacts({ trigger }: { trigger: NotificationTrigger }) {
  const t = useTranslations("notifications.automations");
  const seller = sellerRecipients(trigger);
  const sla = isSlaTrigger(trigger.key);
  if (!seller && !sla) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      {seller && (
        <li className="inline-flex items-center gap-1">
          <Users className="h-3 w-3" aria-hidden="true" />
          {seller.permission
            ? t("recipientsOwnerAndPermission", { permission: seller.permission })
            : t("recipientsOwnerOnly")}
        </li>
      )}
      {seller && (
        <li className="inline-flex items-center gap-1">
          <Store className="h-3 w-3" aria-hidden="true" />
          {seller.preference
            ? t("preferenceStops", { preference: seller.preference })
            : t("preferenceNone")}
        </li>
      )}
      {sla && (
        <li className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <Link href={SLA_REMINDERS_HREF} className="font-medium text-primary hover:underline">
            {t("slaTimingLink")}
          </Link>
        </li>
      )}
    </ul>
  );
}

function VariableChips({ trigger, label }: { trigger: NotificationTrigger; label: string }) {
  if (trigger.variables.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="mr-1 text-[11px] text-muted-foreground">{label}:</span>
      {trigger.variables.map((v) => (
        <code
          key={v}
          title={trigger.sample[v] ? `e.g. ${trigger.sample[v]}` : undefined}
          className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground"
        >
          {`{{${v}}}`}
        </code>
      ))}
    </div>
  );
}

function RiderPanel({
  template,
  loading,
  error,
  onRetry,
}: {
  template: NotificationTemplate | null;
  loading: boolean;
  error: AdminApiError | null;
  onRetry: () => void;
}) {
  const t = useTranslations("notifications.automations");
  const tc = useTranslations("notifications.common");
  return (
    <Card className="border-border/80 py-0 gap-0 shadow-xs">
      <CardHeader className="p-5 pb-3 space-y-1">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Bike className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {t("riderTitle")}
        </CardTitle>
        <p className="text-xs text-muted-foreground leading-relaxed">{t("riderDescription")}</p>
      </CardHeader>
      <CardContent className="px-5 pb-5 space-y-3 text-xs">
        {error && <ErrorBanner error={error} onRetry={onRetry} />}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
          <div className="space-y-0.5 min-w-0">
            <p className="font-medium text-foreground">{t("riderTemplateStatus")}</p>
            <code className="font-mono text-[11px] text-muted-foreground">{RIDER_TEMPLATE_CODE}</code>
          </div>
          {loading ? (
            <span className="text-muted-foreground">{tc("loading")}</span>
          ) : template ? (
            <div className="flex items-center gap-2">
              <ChannelBadge channel="PUSH" />
              <StatusBadge
                label={template.isActive ? tc("active") : tc("inactive")}
                tone={template.isActive ? "success" : "neutral"}
              />
              <Button asChild size="sm" variant="outline" className="h-8 gap-1 text-xs">
                <Link href={`/admin/notifications/templates/${template.id}`}>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  {t("riderOpenTemplate")}
                </Link>
              </Button>
            </div>
          ) : (
            !error && <span className="text-[var(--admin-warning-fg,#8A5300)]">{t("riderTemplateMissing")}</span>
          )}
        </div>
        <Button asChild size="sm" variant="ghost" className="h-8 gap-1 px-2 text-xs">
          <Link href="/admin/notifications/messages?trigger=RIDER_TRIP_ASSIGNED">
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
            {t("riderViewLogs")}
          </Link>
        </Button>
        <p className="flex items-start gap-1.5 rounded-lg bg-muted/40 p-2.5 text-muted-foreground leading-relaxed">
          <Info className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
          <span>{t("riderNoTriggers")}</span>
        </p>
      </CardContent>
    </Card>
  );
}

function TemplateSlotRow({
  channel,
  template,
  noneLabel,
  offLabel,
  recipientLabel,
}: {
  channel: NotificationChannel;
  template: TemplateRef | null;
  noneLabel: string;
  offLabel: string;
  recipientLabel: string | null;
}) {
  return (
    <div className="flex items-start justify-between gap-2 min-w-0">
      <div className="flex flex-col gap-0.5 min-w-0">
        <ChannelBadge channel={channel} />
        {recipientLabel && template && (
          <span className="pl-1 text-[10px] text-muted-foreground">{recipientLabel}</span>
        )}
      </div>
      {template ? (
        <Link
          href={`/admin/notifications/templates/${template.id}`}
          className="text-xs font-medium text-foreground hover:text-primary hover:underline truncate text-right"
        >
          {template.name}
          {!template.isActive && (
            <span className="ml-1.5 text-[11px] text-[var(--admin-warning-fg,#8A5300)]">
              ({offLabel})
            </span>
          )}
        </Link>
      ) : (
        <span className="text-xs text-muted-foreground">{noneLabel}</span>
      )}
    </div>
  );
}

function CountPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "danger" | "neutral";
}) {
  const cls =
    tone === "success"
      ? "bg-[var(--admin-success-bg,#ECF8F0)] text-[var(--admin-success-fg,#146C36)]"
      : tone === "warning"
        ? "bg-[var(--admin-warning-bg,#FEF6E6)] text-[var(--admin-warning-fg,#8A5300)]"
        : tone === "danger"
          ? "bg-[var(--admin-danger-bg,#FEF2F2)] text-[var(--admin-danger-fg,#B91C1C)]"
          : "bg-muted text-muted-foreground";
  return (
    <div className={`rounded-lg px-2 py-1.5 ${cls}`}>
      <div className="text-sm font-semibold tabular-nums leading-tight">{value}</div>
      <div className="text-[10px] opacity-90">{label}</div>
    </div>
  );
}

interface CompatIssue {
  channel: NotificationChannel;
  kind: "unknown_vars" | "inactive" | "link_mismatch" | "otp";
  text: string;
  blocking: boolean;
}

function AutomationFormDialog({
  automation,
  initialTrigger,
  triggers,
  templates,
  templatesError,
  audienceLabel,
  onClose,
  onSaved,
}: {
  automation: NotificationAutomation | null;
  initialTrigger?: string;
  triggers: NotificationTrigger[];
  templates: NotificationTemplate[];
  templatesError: AdminApiError | null;
  audienceLabel: (audience: string) => string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("notifications.automations");
  const tc = useTranslations("notifications.common");
  const editing = Boolean(automation);

  const [name, setName] = React.useState(automation?.name ?? "");
  const [trigger, setTrigger] = React.useState(
    automation?.trigger ?? initialTrigger ?? triggers[0]?.key ?? ""
  );
  const [delayMinutes, setDelayMinutes] = React.useState(
    String(
      automation?.delayMinutes ??
        (trigger === "CART_ABANDONED" ? 60 : 0)
    )
  );
  const [slots, setSlots] = React.useState<Record<NotificationChannel, string>>({
    SMS: automation?.smsTemplate?.id ?? "",
    EMAIL: automation?.emailTemplate?.id ?? "",
    PUSH: automation?.pushTemplate?.id ?? "",
  });
  const [isActive, setIsActive] = React.useState(automation?.isActive ?? false);

  const triggerDef = triggers.find((tr) => tr.key === trigger) ?? null;
  const audience = triggerDef?.audience ?? (trigger.startsWith("SELLER_") ? "SELLER" : null);
  const policy = delayPolicy(trigger);
  const slaTiming = policy.mode === "sla";
  const minDelay = policy.mode === "delay" ? policy.min : 0;
  const templateMap = new Map(templates.map((tpl) => [tpl.id, tpl]));
  const originalRefs: Record<NotificationChannel, TemplateRef | null> = {
    SMS: automation?.smsTemplate ?? null,
    EMAIL: automation?.emailTemplate ?? null,
    PUSH: automation?.pushTemplate ?? null,
  };
  /** OTP templates (and {{otp}}) are refused, including one already stored on this automation. */
  const isRestricted = (id: string) => {
    const tpl = templateMap.get(id);
    if (tpl) return isOtpRestrictedTemplate(tpl);
    return CHANNELS.some((c) => originalRefs[c]?.id === id && originalRefs[c]?.category === "OTP");
  };

  const audienceGroups = [...new Set(triggers.map((tr) => tr.audience))].sort(
    (a, b) =>
      (AUDIENCE_ORDER.indexOf(a) + 1 || 99) - (AUDIENCE_ORDER.indexOf(b) + 1 || 99)
  );

  const channelLabel = (channel: NotificationChannel) => tc(`channels.${channel}`);
  const linkKindLabel = (kind: ReturnType<typeof classifyNotificationLink>) =>
    t(`linkKinds.${kind}`);

  /** What a template choice means for this trigger: missing variables, off, wrong screen. */
  const compatIssues: CompatIssue[] = [];
  for (const channel of CHANNELS) {
    if (slots[channel] && isRestricted(slots[channel])) {
      compatIssues.push({
        channel,
        kind: "otp",
        blocking: true,
        text: t("compatOtpBlocked", { channel: channelLabel(channel) }),
      });
      continue;
    }
    const tpl = slots[channel] ? templateMap.get(slots[channel]) : undefined;
    if (!tpl) continue;
    const missing = variablesMissingForTrigger(tpl.variables, triggerDef);
    if (missing.length) {
      compatIssues.push({
        channel,
        kind: "unknown_vars",
        blocking: false,
        text: t("compatUnknownVars", {
          channel: channelLabel(channel),
          vars: missing.map((v) => `{{${v}}}`).join(", "),
        }),
      });
    }
    if (!tpl.isActive) {
      compatIssues.push({
        channel,
        kind: "inactive",
        blocking: isActive,
        text: t("compatInactive", { channel: channelLabel(channel), name: tpl.name }),
      });
    }
    if (channel === "PUSH") {
      const kind = classifyNotificationLink(tpl.link);
      if (linkAudienceMismatch(kind, audience)) {
        compatIssues.push({
          channel,
          kind: "link_mismatch",
          blocking: false,
          text: t("compatLinkMismatch", {
            link: tpl.link ?? "",
            kind: linkKindLabel(kind),
            audience: audience ? audienceLabel(audience) : "",
          }),
        });
      }
    }
  }
  const selectedChannels = CHANNELS.filter((c) => slots[c]);

  const optionLabel = (tpl: NotificationTemplate) => {
    const missing = variablesMissingForTrigger(tpl.variables, triggerDef).length;
    return [
      `${tpl.name} (${tpl.code})`,
      !tpl.isActive ? tc("inactive") : null,
      missing ? t("optionMissingVars", { count: missing }) : null,
    ]
      .filter(Boolean)
      .join(" — ");
  };

  const handleTriggerChange = (next: string) => {
    setTrigger(next);
    if (next === "CART_ABANDONED" && Number(delayMinutes) < MIN_CART_DELAY_MINUTES) {
      setDelayMinutes("60");
    }
  };

  const delayNumber = Number(delayMinutes);
  const delayLabel = (m: number) =>
    formatDelayLabel(m, {
      immediate: t("delayImmediate"),
      min: (mm) => t("delayMinutes", { count: mm }),
      hours: (h, mm) => t("delayHours", { hours: h, minutes: mm }),
    });

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? t("editAutomation") : t("newAutomation")}
      submitLabel={tc("save")}
      size="lg"
      notice={
        <ul className="list-disc pl-4 space-y-0.5">
          <li>{t("noteActivatedFromNow")}</li>
          {!editing && <li>{t("noteCreatedOff")}</li>}
          {trigger === "CART_ABANDONED" && <li>{t("noteCartDelay")}</li>}
          {slaTiming && <li>{t("slaNoDelay")}</li>}
        </ul>
      }
      onSubmit={async () => {
        const problemText: Record<AutomationFormProblem, string> = {
          name_required: t("nameRequired"),
          delay_range: t("delayRange", { max: MAX_DELAY_MINUTES.toLocaleString("en-IN") }),
          cart_delay_min: t("cartDelayMin", { minutes: MIN_CART_DELAY_MINUTES }),
          no_template: t("atLeastOneTemplate"),
          otp_template: t("otpTemplateRefused"),
        };
        const errs: Record<string, string> = {};
        if (!trigger) errs.trigger = t("triggerRequired");
        const built = buildAutomationBody(
          trigger,
          { name, delayMinutes, slots, isActive },
          automation
            ? {
                name: automation.name,
                delayMinutes: automation.delayMinutes,
                isActive: automation.isActive,
                slots: {
                  SMS: automation.smsTemplate?.id ?? "",
                  EMAIL: automation.emailTemplate?.id ?? "",
                  PUSH: automation.pushTemplate?.id ?? "",
                },
              }
            : null,
          isRestricted
        );
        if (!built.ok) {
          for (const [field, problem] of Object.entries(built.errors)) {
            if (problem) errs[field] = problemText[problem];
          }
        }
        for (const issue of compatIssues) {
          if (issue.blocking) errs[SLOT_FIELD[issue.channel]] ??= issue.text;
        }
        if (Object.keys(errs).length > 0 || !built.ok) throw clientValidationError(errs);

        if (editing) {
          // Only what changed: other admins' template choices and the switch stay as they are.
          if (built.changed.length === 0) {
            toast.info(t("nothingChanged"));
            return;
          }
          const res = await notificationsAdminService.updateAutomation(automation!.id, built.body);
          toast.success(res.message || t("updatedToast"));
        } else {
          const res = await notificationsAdminService.createAutomation({
            ...built.body,
            name: built.body.name ?? name.trim(),
            trigger,
          });
          toast.success(res.message || t("createdToast"));
        }
        onSaved();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("nameLabel")} name="name" required>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("namePlaceholder")}
            maxLength={120}
          />
        </FormField>

        <FormField
          label={t("triggerLabel")}
          name="trigger"
          required
          hint={editing ? t("triggerLockedHint") : undefined}
        >
          <Select value={trigger || undefined} disabled={editing} onValueChange={handleTriggerChange}>
            <SelectTrigger id="trigger" className="h-9">
              <SelectValue placeholder={t("triggerPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {audienceGroups.map((aud) => (
                <SelectGroup key={aud}>
                  <SelectLabel>{audienceLabel(aud)}</SelectLabel>
                  {triggers
                    .filter((tr) => tr.audience === aud)
                    .map((tr) => (
                      <SelectItem key={tr.key} value={tr.key}>
                        {tr.label}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
              {editing && automation && !triggerDef && (
                <SelectItem value={automation.trigger}>{automation.triggerLabel}</SelectItem>
              )}
            </SelectContent>
          </Select>
        </FormField>

        {triggerDef && (
          <div className="sm:col-span-2 space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="text-[10px]">
                {audienceLabel(triggerDef.audience)}
              </Badge>
              <code className="font-mono text-[11px] text-muted-foreground">{triggerDef.key}</code>
            </div>
            <p className="text-muted-foreground leading-relaxed">{triggerDef.description}</p>
            <TriggerFacts trigger={triggerDef} />
            <VariableChips trigger={triggerDef} label={t("variablesLabel")} />
          </div>
        )}

        {slaTiming ? (
          <div className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] p-3 text-xs text-[var(--admin-info-fg,#0369A1)]">
            <Clock className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
            <div className="space-y-1">
              <p className="leading-relaxed">{t("slaNoDelay")}</p>
              <Link href={SLA_REMINDERS_HREF} className="font-semibold underline underline-offset-2">
                {t("slaTimingLink")}
              </Link>
            </div>
          </div>
        ) : (
        <FormField
          label={t("delayFieldLabel")}
          name="delayMinutes"
          hint={t("delayFieldHint")}
          className="sm:col-span-2"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("delayPresetsLabel")}>
              {DELAY_PRESETS.filter((m) => m >= minDelay).map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant={delayNumber === m ? "default" : "outline"}
                  aria-pressed={delayNumber === m}
                  onClick={() => setDelayMinutes(String(m))}
                  className="h-7 rounded-md px-2.5 text-xs"
                >
                  {delayLabel(m)}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Input
                id="delayMinutes"
                type="number"
                min={minDelay}
                max={MAX_DELAY_MINUTES}
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(e.target.value)}
                className="h-9 w-32"
              />
              <span className="text-xs text-muted-foreground">
                {t("minutesUnit")}
                {Number.isInteger(delayNumber) && delayNumber >= 0 && ` · ${delayLabel(delayNumber)}`}
              </span>
            </div>
          </div>
        </FormField>
        )}

        {templatesError && (
          <div className="sm:col-span-2">
            <ErrorBanner error={templatesError} />
          </div>
        )}

        {CHANNELS.map((channel) => {
          const options = templates.filter(
            (tpl) => tpl.channel === channel && !isOtpRestrictedTemplate(tpl)
          );
          const optionIds = new Set(options.map((tpl) => tpl.id));
          const field = SLOT_FIELD[channel];
          return (
            <FormField
              key={channel}
              label={
                <span className="inline-flex items-center gap-2">
                  {t(`${channel.toLowerCase()}TemplateLabel` as "smsTemplateLabel")}
                  {audience && (audience === "SELLER" || audience === "CUSTOMER") && (
                    <span className="text-[11px] font-normal text-muted-foreground">
                      → {t(`deliveryTo.${audience}.${channel}`)}
                    </span>
                  )}
                </span>
              }
              name={field}
              className="sm:col-span-2"
            >
              <Select
                value={slots[channel] || NO_TEMPLATE}
                onValueChange={(v) =>
                  setSlots((prev) => ({ ...prev, [channel]: v === NO_TEMPLATE ? "" : v }))
                }
              >
                <SelectTrigger id={field} className="h-9">
                  <SelectValue placeholder={t("templatePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TEMPLATE}>{t("templatePlaceholder")}</SelectItem>
                  {options.map((tpl) => (
                    <SelectItem key={tpl.id} value={tpl.id}>
                      {optionLabel(tpl)}
                    </SelectItem>
                  ))}
                  {slots[channel] && !optionIds.has(slots[channel]) && (
                    <SelectItem value={slots[channel]}>
                      {(templateMap.get(slots[channel])?.name ?? originalRefs[channel]?.name ?? slots[channel]) +
                        (isRestricted(slots[channel]) ? ` — ${t("otpBlockedOption")}` : "")}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </FormField>
          );
        })}

        {/* Template ↔ trigger check */}
        <div className="sm:col-span-2 space-y-1.5" aria-live="polite">
          <p className="text-xs font-medium text-foreground">{t("compatTitle")}</p>
          {selectedChannels.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("noChannelsSelected")}</p>
          ) : compatIssues.length === 0 ? (
            <p className="flex items-center gap-1.5 text-xs text-[var(--admin-success-fg,#146C36)]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("compatOk", { channels: selectedChannels.map(channelLabel).join(", ") })}
            </p>
          ) : (
            <ul className="space-y-1">
              {compatIssues.map((issue, i) => (
                <li
                  key={`${issue.channel}-${issue.kind}-${i}`}
                  className={cn(
                    "flex items-start gap-1.5 rounded-md px-2 py-1.5 text-xs",
                    issue.blocking
                      ? "bg-[var(--admin-danger-bg,#FEF2F2)] text-[var(--admin-danger-fg,#B91C1C)]"
                      : "bg-[var(--admin-warning-bg,#FEF6E6)] text-[var(--admin-warning-fg,#8A5300)]"
                  )}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" aria-hidden="true" />
                  <span>{issue.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="sm:col-span-2">
          <SwitchField
            label={t("isActiveLabel")}
            description={t("isActiveDescription")}
            checked={isActive}
            onCheckedChange={setIsActive}
            name="isActive"
          />
        </div>
      </div>
    </FormDialog>
  );
}
