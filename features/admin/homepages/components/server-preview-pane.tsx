"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  ExternalLink,
  Gift,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Tag,
  TicketPercent,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { ErrorBanner } from "@/components/admin/error-banner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatMoney } from "@/lib/admin-format";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import type { DeliveryType } from "@/types/admin";
import type {
  HomeActionView,
  HomeBannerView,
  HomeBudgetView,
  HomeCouponView,
  HomeDeliveryView,
  HomeDraft,
  HomeDraftTab,
  HomeGroupView,
  HomeIssue,
  HomePreviewResponse,
  HomePreviewSection,
  HomeProductTileView,
  HomePromoView,
  HomeTileView,
  HomeTrustView,
  HomeVersion,
  PublicAppHomeResponse,
  PublicWebHomeResponse,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatCampaignCountdown, formatIstDateTime } from "../homepage-dates";
import {
  DELIVERY_REASON_TEXT,
  isKnownSectionType,
  isValidIndianPincode,
  platformToPath,
  rewardHeadline,
} from "../homepage-rules";
import { HomepageMediaThumb } from "./homepage-shared";

interface ServerPreviewPaneProps {
  draft: HomeDraft;
  liveVersion: HomeVersion | null;
  tabs: HomeDraftTab[];
  dirtyTargetKey: string | null;
  lastServerSyncAt: string | null;
  onSelectSectionByKey: (sectionKey: string) => void;
  onIssuesUpdated?: (issues: HomeIssue[]) => void;
}

type FrameMode = "phone" | "desktop" | "mobile";

function describeViewAction(action: HomeActionView | null): string {
  if (!action) return "No link";
  if (action.type === "COUPON") return action.couponCode ? `Coupon code: ${action.couponCode}` : "Coupon";
  if (action.type === "HOME_SECTION") return `Open section: ${action.sectionKey}`;
  if (action.type === "EXTERNAL_URL") return `External URL: ${action.url}`;
  return `${action.type}: ${action.title || action.slug || action.targetId || "search"}`;
}

function formatCouponHeadline(c: HomeCouponView): string {
  if (c.discountType === "PERCENT") {
    return `${c.discountValue}% OFF${c.maxDiscount ? ` (up to ${formatMoney(c.maxDiscount)})` : ""}`;
  }
  if (c.discountType === "FIXED") return `${formatMoney(c.discountValue)} OFF`;
  if (c.discountType === "FREE_SHIPPING") {
    return c.discountValue === 100 && c.maxDiscount == null
      ? "FREE SHIPPING"
      : `${c.discountValue}% off shipping${c.maxDiscount == null ? "" : ` (up to ${formatMoney(c.maxDiscount)})`}`;
  }
  if (c.discountType === "BUY_X_GET_Y") {
    return rewardHeadline(c);
  }
  return c.title;
}

export function ServerPreviewPane({
  draft,
  liveVersion,
  tabs,
  dirtyTargetKey,
  onSelectSectionByKey,
  onIssuesUpdated,
}: ServerPreviewPaneProps) {
  const path = platformToPath(draft.platform);
  const [frameMode, setFrameMode] = React.useState<FrameMode>(
    draft.platform === "APP" ? "phone" : "desktop"
  );
  const [fullscreen, setFullscreen] = React.useState(false);

  const [requestedTab, setTabKey] = React.useState<string>("ALL");
  const tabKey = tabs.some((tab) => tab.key === requestedTab) ? requestedTab : "ALL";
  const [deliveryType, setDeliveryType] = React.useState<DeliveryType>("STANDARD");
  const [pincodeInput, setPincodeInput] = React.useState("");
  const [pincodeError, setPincodeError] = React.useState<string | null>(null);
  const [appliedPincode, setAppliedPincode] = React.useState<string>("");

  const [compareLive, setCompareLive] = React.useState(false);
  const [previewTick, setPreviewTick] = React.useState(0);
  const [liveTick, setLiveTick] = React.useState(0);

  // Shared library changes can go live while this editor is in another tab.
  React.useEffect(() => {
    const refresh = () => {
      setPreviewTick((value) => value + 1);
      setLiveTick((value) => value + 1);
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  const [previewState, setPreviewState] = React.useState<{
    contextKey: string;
    revision: number;
    tick: number;
    data: HomePreviewResponse | null;
    error: AdminApiError | null;
  } | null>(null);

  const [liveState, setLiveState] = React.useState<{
    contextKey: string;
    tick: number;
    data: PublicAppHomeResponse | PublicWebHomeResponse | null;
    error: AdminApiError | null;
  } | null>(null);

  const onIssuesUpdatedRef = React.useRef(onIssuesUpdated);
  React.useEffect(() => {
    onIssuesUpdatedRef.current = onIssuesUpdated;
  }, [onIssuesUpdated]);

  const contextKey = `${draft.platform}:${draft.id}:${draft.revision}:${tabKey}:${deliveryType}:${appliedPincode}`;

  React.useEffect(() => {
    let active = true;
    const targetKey = contextKey;
    const targetRev = draft.revision;
    const targetTick = previewTick;

    homepagesAdminService
      .preview(path, {
        tab: draft.platform === "APP" ? tabKey : undefined,
        deliveryType,
        pincode: appliedPincode || undefined,
      })
      .then((res) => {
        if (!active) return;
        setPreviewState({
          contextKey: targetKey,
          revision: targetRev,
          tick: targetTick,
          data: res.data,
          error: null,
        });
        onIssuesUpdatedRef.current?.(res.data.issues ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setPreviewState((prev) => ({
          contextKey: targetKey,
          revision: targetRev,
          tick: targetTick,
          data: prev?.contextKey === targetKey ? prev.data : null,
          error: parseAdminApiError(err),
        }));
      });

    return () => {
      active = false;
    };
  }, [contextKey, draft.platform, draft.revision, path, tabKey, deliveryType, appliedPincode, previewTick]);

  React.useEffect(() => {
    if (!compareLive) return;
    let active = true;
    const targetKey = contextKey;
    const targetTick = liveTick;
    const controller = new AbortController();

    homepagesAdminService
      .getPublicLiveHomepage(
        path,
        {
          tab: draft.platform === "APP" ? tabKey : undefined,
          deliveryType,
          pincode: appliedPincode || undefined,
        },
        controller.signal
      )
      .then((res) => {
        if (!active) return;
        setLiveState({
          contextKey: targetKey,
          tick: targetTick,
          data: res,
          error: null,
        });
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setLiveState({
          contextKey: targetKey,
          tick: targetTick,
          data: null,
          error: parseAdminApiError(err),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [compareLive, contextKey, path, draft.platform, tabKey, deliveryType, appliedPincode, liveTick]);

  const loading =
    !previewState || previewState.contextKey !== contextKey || previewState.tick !== previewTick;
  const previewError = previewState?.contextKey === contextKey ? previewState.error : null;
  const previewData = !loading && !previewError && previewState?.data
    ? { contextKey: previewState.contextKey, revision: previewState.revision, data: previewState.data }
    : null;

  const liveLoading =
    compareLive && (!liveState || liveState.contextKey !== contextKey || liveState.tick !== liveTick);
  const liveError = liveState?.contextKey === contextKey ? liveState.error : null;
  const liveData = !liveLoading && liveState?.contextKey === contextKey ? liveState.data : null;

  const runPreview = () => setPreviewTick((t) => t + 1);
  const loadLiveComparison = () => setLiveTick((t) => t + 1);

  const handleApplyPincode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincodeInput.trim();
    if (!cleaned) {
      setPincodeError(null);
      setAppliedPincode("");
      return;
    }
    if (!isValidIndianPincode(cleaned)) {
      setPincodeError("Enter a valid 6-digit Indian pincode (starting with 1–9).");
      return;
    }
    setPincodeError(null);
    setAppliedPincode(cleaned);
  };

  const issues = previewData?.data.issues ?? [];
  const errors = issues.filter((i) => i.level === "ERROR");
  const warnings = issues.filter((i) => i.level === "WARNING");

  const previewToolbar = (
    <div className="space-y-3 rounded-xl border border-border/80 bg-card p-3.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="text-[11px]">
            Server Preview · Saved Rev {draft.revision}
          </Badge>
          {previewData?.data.homepage.serverTime && (
            <span className="text-[11px] text-muted-foreground">
              Server time: {formatIstDateTime(previewData.data.homepage.serverTime)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {draft.platform === "WEB" && (
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/40">
              <Button
                type="button"
                size="sm"
                variant={frameMode === "desktop" ? "secondary" : "ghost"}
                onClick={() => setFrameMode("desktop")}
                className="h-7 px-2 text-xs gap-1"
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                Desktop
              </Button>
              <Button
                type="button"
                size="sm"
                variant={frameMode === "mobile" ? "secondary" : "ghost"}
                onClick={() => setFrameMode("mobile")}
                className="h-7 px-2 text-xs gap-1"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Mobile Web
              </Button>
            </div>
          )}

          <Button
            type="button"
            size="sm"
            variant={compareLive ? "secondary" : "outline"}
            onClick={() => setCompareLive((v) => !v)}
            className="h-8 text-xs"
          >
            {compareLive ? "Hide Live Comparison" : "Compare with Live"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void runPreview()}
            className="h-8 text-xs gap-1"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
            Refresh
          </Button>

          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => setFullscreen((v) => !v)}
            className="h-8 w-8"
            aria-label={fullscreen ? "Exit full-screen preview" : "Open full-screen preview"}
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Filters Row */}
      <form
        onSubmit={handleApplyPincode}
        className="flex flex-wrap items-end gap-3 pt-1 border-t border-border/70"
      >
        {draft.platform === "APP" && (
          <div className="space-y-1 min-w-[160px]">
            <Label htmlFor="prev-tab" className="text-[11px] font-semibold">
              App Tab (Key)
            </Label>
            <Select value={tabKey} onValueChange={setTabKey}>
              <SelectTrigger id="prev-tab" className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{tabs.find((tab) => tab.key === "ALL")?.label || "ALL"}</SelectItem>
                {tabs
                  .filter((t) => t.key !== "ALL")
                  .map((t) => (
                    <SelectItem key={t.id} value={t.key}>
                      {t.label} ({t.key})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1 min-w-[175px]">
          <Label htmlFor="prev-delivery" className="text-[11px] font-semibold">
            Delivery Mode
          </Label>
          <Select
            value={deliveryType}
            onValueChange={(v) => setDeliveryType(v as DeliveryType)}
          >
            <SelectTrigger id="prev-delivery" className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="STANDARD">Standard Delivery</SelectItem>
              <SelectItem value="SAME_DAY">Same-day / Quick Drop</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="prev-pincode" className="text-[11px] font-semibold">
            Shopper Pincode
          </Label>
          <div className="flex items-center gap-1.5">
            <Input
              id="prev-pincode"
              value={pincodeInput}
              maxLength={6}
              inputMode="numeric"
              onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="e.g. 560001"
              className="h-8 w-28 text-xs font-mono"
            />
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
              Check
            </Button>
            {appliedPincode && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs px-2"
                onClick={() => {
                  setPincodeInput("");
                  setAppliedPincode("");
                  setPincodeError(null);
                }}
              >
                Clear
              </Button>
            )}
          </div>
          {pincodeError && <p className="text-[11px] text-rose-600">{pincodeError}</p>}
        </div>
      </form>
    </div>
  );

  const previewBody = (
    <div className="space-y-4">
      {previewToolbar}

      {dirtyTargetKey && (
        <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <AlertTitle className="text-xs font-semibold">
            Unsaved edits exist in the inspector
          </AlertTitle>
          <AlertDescription className="text-xs">
            Server preview evaluates the last saved draft revision ({draft.revision}). Save your
            section or item edits first to preview those changes.
          </AlertDescription>
        </Alert>
      )}

      {previewError && <ErrorBanner error={previewError} onRetry={() => void runPreview()} />}

      {/* Publish Blockers & Warnings */}
      {issues.length > 0 && (
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="py-3 px-4">
            <CardTitle className="text-xs font-semibold flex flex-wrap items-center gap-2">
              Validation Issues Evaluated Now
              {errors.length > 0 && (
                <Badge variant="destructive" className="text-[10px]">
                  {errors.length} blocker{errors.length === 1 ? "" : "s"}
                </Badge>
              )}
              {warnings.length > 0 && (
                <Badge variant="warning" className="text-[10px]">
                  {warnings.length} warning{warnings.length === 1 ? "" : "s"}
                </Badge>
              )}
            </CardTitle>
            <p className="text-[11px] text-muted-foreground">
              ERRORs block immediate publish. WARNINGs prompt review. Note: scheduled releases are
              re-validated at publishAt, so today&apos;s preview does not guarantee future campaign windows.
            </p>
          </CardHeader>
          <CardContent className="px-4 pb-3 space-y-1.5">
            {issues.map((issue, idx) => (
              <div
                key={`${issue.level}-${issue.sectionKey ?? "page"}-${idx}`}
                className={cn(
                  "rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2",
                  issue.level === "ERROR"
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                )}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {issue.level === "ERROR" ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <span className="font-semibold">
                      {issue.sectionKey ? `Section ${issue.sectionKey}: ` : "Homepage: "}
                    </span>
                    <span>{issue.message}</span>
                  </div>
                </div>
                {issue.sectionKey && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 text-[11px] px-2 shrink-0"
                    onClick={() => onSelectSectionByKey(issue.sectionKey!)}
                  >
                    Go to section
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Shopper View + Optional Side-by-Side Live Comparison */}
      <div className={cn("grid gap-4", compareLive ? "xl:grid-cols-2" : "grid-cols-1")}>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs px-1">
            <span className="font-semibold text-foreground">
              Draft Shopper Preview ({draft.platform} · v{draft.number})
            </span>
            {loading && <span className="text-muted-foreground">Rendering on server...</span>}
          </div>
          {previewData?.data.homepage && (
            <ShopperViewportFrame
              homepage={previewData.data.homepage}
              platform={draft.platform}
              frameMode={frameMode}
              onActionClick={(action) => toast.info(describeViewAction(action))}
            />
          )}
        </div>

        {compareLive && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-semibold text-foreground">
                Current Live Public Response (unauthenticated)
              </span>
              <span className="text-[11px] text-muted-foreground">
                {liveVersion ? `v${liveVersion.number}` : "v0 (none live)"} · may be briefly cached
              </span>
            </div>

            {liveError && <ErrorBanner error={liveError} onRetry={() => void loadLiveComparison()} />}
            {liveLoading ? (
              <div className="rounded-xl border border-border p-8 text-center text-xs text-muted-foreground">
                Loading public live homepage...
              </div>
            ) : liveData && liveData.version === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground">No live homepage published yet (v0)</p>
                <p>Customers currently see empty live sections until a version is published.</p>
              </div>
            ) : liveData ? (
              <ShopperViewportFrame
                homepage={liveData}
                platform={draft.platform}
                frameMode={frameMode}
                isPublicLive
                onActionClick={(action) => toast.info(describeViewAction(action))}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <Dialog open onOpenChange={(v) => !v && setFullscreen(false)}>
        <DialogContent className="sm:max-w-7xl max-h-[95vh] overflow-y-auto p-5">
          <DialogHeader>
            <DialogTitle className="text-sm">
              Full-screen Server Preview ({draft.platform === "APP" ? "Flutter App" : "Website"})
            </DialogTitle>
          </DialogHeader>
          {previewBody}
        </DialogContent>
      </Dialog>
    );
  }

  return previewBody;
}

// ── Shopper Viewport Frame & Renderers ──────────────────────────────────────

function ShopperViewportFrame({
  homepage,
  platform,
  frameMode,
  isPublicLive,
  onActionClick,
}: {
  homepage: PublicAppHomeResponse | PublicWebHomeResponse;
  platform: "APP" | "WEB";
  frameMode: FrameMode;
  isPublicLive?: boolean;
  onActionClick: (action: HomeActionView | null) => void;
}) {
  const isNarrow = platform === "APP" || frameMode === "phone" || frameMode === "mobile";
  const serverTime = homepage.serverTime;
  const appTabs = "tabs" in homepage ? homepage.tabs : [];
  const selectedTab = "selectedTab" in homepage ? homepage.selectedTab : null;

  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-background shadow-sm overflow-hidden",
        isNarrow && "max-w-[400px] mx-auto ring-4 ring-muted/60"
      )}
    >
      {/* Top Delivery & App Tabs Bar */}
      <div className="border-b border-border/80 bg-muted/30 p-3 space-y-2">
        <DeliveryBannerStrip delivery={homepage.delivery} />
        {appTabs.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {appTabs.map((t) => (
              <span
                key={t.key}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap border",
                  selectedTab === t.key
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border"
                )}
              >
                {t.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Sections Body */}
      <div className="p-3.5 space-y-5">
        {homepage.sections.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-foreground">No visible sections returned</p>
            <p>
              {homepage.delivery.type === "SAME_DAY" && homepage.delivery.status !== "AVAILABLE"
                ? "Same-day mode returned no eligible sections for this delivery state."
                : "Sections hidden by tab, delivery filter, schedule, or empty content are omitted automatically."}
            </p>
          </div>
        ) : (
          homepage.sections.map((section) => {
            if (!isKnownSectionType(section.type)) {
              return null; // Gracefully hide unknown shopper section types
            }
            return (
              <RenderedPreviewSection
                key={`${section.id}:${serverTime}`}
                section={section}
                isNarrow={isNarrow}
                serverTime={serverTime}
                isPublicLive={Boolean(isPublicLive)}
                onActionClick={onActionClick}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

function DeliveryBannerStrip({ delivery }: { delivery: HomeDeliveryView }) {
  const statusColor =
    delivery.status === "AVAILABLE"
      ? "text-emerald-700 dark:text-emerald-300"
      : delivery.status === "UNKNOWN"
        ? "text-sky-700 dark:text-sky-300"
        : "text-amber-700 dark:text-amber-300";

  return (
    <div className="text-[11px] space-y-0.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("font-semibold flex items-center gap-1", statusColor)}>
          <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {delivery.type === "SAME_DAY" ? "Quick Drop" : "Standard"} · {delivery.status}
        </span>
        {delivery.promiseBy && (
          <span className="text-muted-foreground">
            Arrives by {formatIstDateTime(delivery.promiseBy, false)}
          </span>
        )}
      </div>
      {delivery.reason && (
        <p className="text-muted-foreground">
          {DELIVERY_REASON_TEXT[delivery.reason] ?? delivery.reason}
        </p>
      )}
      {(delivery.message ||
        delivery.minOrderValue !== null ||
        delivery.freeDeliveryAbove !== null) && (
        <p className="text-muted-foreground flex flex-wrap gap-x-2">
          {delivery.message && <span>{delivery.message}</span>}
          {delivery.minOrderValue !== null && (
            <span>Min order: {formatMoney(delivery.minOrderValue)}</span>
          )}
          {delivery.freeDeliveryAbove !== null && (
            <span>Free delivery above {formatMoney(delivery.freeDeliveryAbove)}</span>
          )}
        </p>
      )}
    </div>
  );
}

function RenderedPreviewSection({
  section,
  isNarrow,
  serverTime,
  onActionClick,
}: {
  section: HomePreviewSection;
  isNarrow: boolean;
  serverTime: string;
  isPublicLive: boolean;
  onActionClick: (action: HomeActionView | null) => void;
}) {
  const endsAt = section.campaign?.endsAt;
  const [countdown, setCountdown] = React.useState(() =>
    formatCampaignCountdown(endsAt, serverTime)
  );
  React.useEffect(() => {
    if (!formatCampaignCountdown(endsAt, serverTime)) return;
    const start = performance.now();
    const interval = window.setInterval(() => {
      const label = formatCampaignCountdown(endsAt, serverTime, performance.now() - start);
      setCountdown(label);
      if (label === null) window.clearInterval(interval);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [endsAt, serverTime]);

  return (
    <section className="space-y-2.5">
      {(section.title || section.subtitle || section.seeAll || countdown) && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            {section.title && (
              <h4 className="text-sm font-bold text-foreground leading-tight">{section.title}</h4>
            )}
            {section.subtitle && (
              <p className="text-[11px] text-muted-foreground">{section.subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {countdown && (
              <Badge variant="warning" className="text-[10px] gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {countdown}
              </Badge>
            )}
            {section.seeAll && (
              <button
                type="button"
                onClick={() => onActionClick(section.seeAll)}
                className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-0.5"
              >
                See all
                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Render per structured shopper section payload */}
      {section.type === "HERO_WITH_SIDE_BANNERS" && (
        <div className={cn("grid gap-2", isNarrow ? "grid-cols-2" : "grid-cols-4")}>
          {section.sideBanners?.topLeft && (
            <PreviewBannerCard
              banner={section.sideBanners.topLeft}
              useMobileImage={isNarrow}
              onClick={() => onActionClick(section.sideBanners!.topLeft!.action)}
            />
          )}
          <div className={cn(isNarrow ? "col-span-2 order-first" : "col-span-2 row-span-2")}>
            {section.mainSlides && section.mainSlides.length > 0 && (
              <PreviewHeroSlides
                slides={section.mainSlides}
                narrow={isNarrow}
                onActionClick={onActionClick}
              />
            )}
          </div>
          {section.sideBanners?.topRight && (
            <PreviewBannerCard
              banner={section.sideBanners.topRight}
              useMobileImage={isNarrow}
              onClick={() => onActionClick(section.sideBanners!.topRight!.action)}
            />
          )}
          {section.sideBanners?.bottomLeft && (
            <PreviewBannerCard
              banner={section.sideBanners.bottomLeft}
              useMobileImage={isNarrow}
              onClick={() => onActionClick(section.sideBanners!.bottomLeft!.action)}
            />
          )}
          {section.sideBanners?.bottomRight && (
            <PreviewBannerCard
              banner={section.sideBanners.bottomRight}
              useMobileImage={isNarrow}
              onClick={() => onActionClick(section.sideBanners!.bottomRight!.action)}
            />
          )}
        </div>
      )}

      {section.type === "FULL_WIDTH_BANNER" && section.banner && (
        <PreviewBannerCard
          banner={section.banner}
          useMobileImage={isNarrow}
          onClick={() => onActionClick(section.banner!.action)}
        />
      )}

      {(section.type === "BANNER_SLIDER" || section.type === "DEPARTMENT_BANNERS") &&
        section.items && (
          <div
            className={cn(
              "grid gap-2",
              section.type === "DEPARTMENT_BANNERS" && !isNarrow
                ? "grid-cols-4"
                : section.type === "DEPARTMENT_BANNERS"
                  ? "grid-cols-2"
                  : "grid-cols-1"
            )}
          >
            {(section.items as HomeBannerView[]).map((b) => (
              <PreviewBannerCard
                key={b.id}
                banner={b}
                useMobileImage={isNarrow}
                onClick={() => onActionClick(b.action)}
              />
            ))}
          </div>
        )}

      {section.type === "OCCASION_GRID" && (
        <div className={cn("grid gap-2.5", !isNarrow && section.sideBanner ? "grid-cols-4" : "grid-cols-1")}>
          <div
            className={cn(
              "grid gap-2",
              !isNarrow && section.sideBanner ? "col-span-3 grid-cols-4" : isNarrow ? "grid-cols-2" : "grid-cols-4"
            )}
          >
            {((section.items ?? []) as HomeTileView[]).map((t) => (
              <PreviewTileCard key={t.id} tile={t} onClick={() => onActionClick(t.action)} />
            ))}
          </div>
          {section.sideBanner && (
            <PreviewBannerCard
              banner={section.sideBanner}
              useMobileImage={isNarrow}
              onClick={() => onActionClick(section.sideBanner!.action)}
            />
          )}
        </div>
      )}

      {section.type === "COLLECTION_GROUPS" && section.groups && (
        <div className={cn("grid gap-3", isNarrow ? "grid-cols-1" : "grid-cols-3")}>
          {(section.groups as HomeGroupView[]).map((grp) => (
            <div key={grp.id} className="rounded-xl border border-border bg-muted/20 p-2.5 space-y-2">
              <button
                type="button"
                onClick={() => onActionClick(grp.action)}
                className="text-left w-full"
              >
                <p className="text-xs font-semibold truncate">{grp.title}</p>
                {grp.subtitle && (
                  <p className="text-[11px] text-muted-foreground truncate">{grp.subtitle}</p>
                )}
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                {grp.items.map((t) => (
                  <PreviewTileCard key={t.id} tile={t} compact onClick={() => onActionClick(t.action)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {section.type === "BUDGET_GRID" && section.items && (
        <div className={cn("grid gap-2", isNarrow ? "grid-cols-2" : "grid-cols-4")}>
          {(section.items as HomeBudgetView[]).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onActionClick(b.action)}
              className="rounded-xl border border-border bg-muted/30 p-3 text-left hover:border-primary/50"
            >
              <p className="text-xs font-bold text-foreground">{b.label}</p>
              {b.subtitle && <p className="text-[11px] text-muted-foreground">{b.subtitle}</p>}
              <p className="text-[10px] text-primary mt-1 font-medium">
                {b.productCount} products
              </p>
            </button>
          ))}
        </div>
      )}

      {section.type === "PROMO_STRIP" && section.items && (
        <div className={cn("grid gap-2", isNarrow ? "grid-cols-1" : "grid-cols-2")}>
          {(section.items as HomePromoView[]).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onActionClick(p.action)}
              className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-left"
            >
              <p className="text-xs font-semibold">{p.title}</p>
              {p.subtitle && <p className="text-[11px] text-muted-foreground">{p.subtitle}</p>}
            </button>
          ))}
        </div>
      )}

      {section.type === "TRUST_STRIP" && section.items && (
        <div className={cn("grid gap-2", isNarrow ? "grid-cols-2" : "grid-cols-5")}>
          {(section.items as HomeTrustView[]).map((tr) => (
            <div key={tr.id} className="rounded-lg border border-border/80 bg-muted/20 p-2 text-center space-y-0.5">
              {tr.icon === "GIFT" ? (
                <Gift className="h-4 w-4 mx-auto text-primary" aria-hidden="true" />
              ) : tr.icon === "TRUCK" ? (
                <Truck className="h-4 w-4 mx-auto text-primary" aria-hidden="true" />
              ) : tr.icon === "RETURN" ? (
                <RotateCcw className="h-4 w-4 mx-auto text-primary" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4 mx-auto text-primary" aria-hidden="true" />
              )}
              <p className="text-[11px] font-semibold leading-tight">{tr.title}</p>
              {tr.text && <p className="text-[10px] text-muted-foreground">{tr.text}</p>}
            </div>
          ))}
        </div>
      )}

      {section.type === "COUPON_STRIP" && section.items && (
        <div className={cn("grid gap-2", isNarrow ? "grid-cols-1" : "grid-cols-3")}>
          {(section.items as HomeCouponView[]).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onActionClick(c.action)}
              className="rounded-xl border border-dashed border-emerald-500/50 bg-emerald-500/5 p-3 text-left space-y-1 hover:bg-emerald-500/10"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-1.5 py-0.5 text-[10px] font-mono font-bold">
                  <TicketPercent className="h-3 w-3" aria-hidden="true" />
                  {c.code}
                </span>
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {formatCouponHeadline(c)}
                </span>
              </div>
              <p className="text-xs font-semibold truncate">{c.title}</p>
              {c.description && (
                <p className="text-[11px] text-muted-foreground line-clamp-1">{c.description}</p>
              )}
              <p className="text-[10px] text-muted-foreground">
                {c.minOrderValue !== null ? `Min order ${formatMoney(c.minOrderValue)} · ` : ""}
                {c.seller ? c.seller.name : "Marketplace offer"}
              </p>
            </button>
          ))}
        </div>
      )}

      {(section.type === "PRODUCT_CAROUSEL" || section.type === "LOOK_COLLECTION") &&
        section.items && (
          <div className={cn("grid gap-2.5", isNarrow ? "grid-cols-2" : "grid-cols-4")}>
            {(section.items as HomeProductTileView[]).map((p) => (
              <div
                key={p.id}
                className="rounded-lg border border-border/80 bg-card overflow-hidden flex flex-col"
              >
                <HomepageMediaThumb
                  srcPath={p.imageUrl}
                  alt={p.title}
                  className="h-28 w-full object-cover bg-muted"
                />
                <div className="p-2 space-y-0.5 text-xs">
                  <p className="text-[10px] font-medium text-muted-foreground truncate">
                    {p.brand?.name}
                  </p>
                  <p className="font-semibold text-foreground line-clamp-1">{p.title}</p>
                  {p.price ? (
                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      <span className="font-bold">{formatMoney(p.price.sellingPrice)}</span>
                      {p.price.mrp > p.price.sellingPrice && (
                        <span className="line-through text-muted-foreground text-[10px]">
                          {formatMoney(p.price.mrp)}
                        </span>
                      )}
                      {p.price.discountPercent > 0 && (
                        <span className="text-emerald-600 font-semibold text-[10px]">
                          {p.price.discountPercent}% off
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">Price unavailable</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

      {[
        "CATEGORY_NAV",
        "CATEGORY_GRID",
        "CATEGORY_DEAL_GRID",
        "TRENDING_CATEGORIES",
        "COLLECTION_GRID",
        "FEATURED_BRANDS",
        "FEATURED_SELLERS",
      ].includes(section.type) &&
        section.items && (
          <div
            className={cn(
              "grid gap-2",
              isNarrow
                ? section.type === "CATEGORY_NAV"
                  ? "grid-cols-3"
                  : "grid-cols-2"
                : "grid-cols-5"
            )}
          >
            {(section.items as HomeTileView[]).map((tile) => (
              <PreviewTileCard
                key={tile.id}
                tile={tile}
                onClick={() => onActionClick(tile.action)}
              />
            ))}
          </div>
        )}
    </section>
  );
}

function PreviewHeroSlides({
  slides,
  narrow,
  onActionClick,
}: {
  slides: HomeBannerView[];
  narrow: boolean;
  onActionClick: (action: HomeActionView | null) => void;
}) {
  const [selected, setSelected] = React.useState(0);
  const index = selected < slides.length ? selected : 0;
  const slide = slides[index];
  if (!slide) return null;
  return (
    <div className="space-y-1.5">
      <PreviewBannerCard
        banner={slide}
        useMobileImage={narrow}
        tall
        onClick={() => onActionClick(slide.action)}
      />
      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button type="button" size="sm" variant="outline" aria-label="Previous hero slide"
            onClick={() => setSelected((index + slides.length - 1) % slides.length)}>
            Previous
          </Button>
          <span className="text-xs" aria-live="polite">{index + 1} / {slides.length}</span>
          <Button type="button" size="sm" variant="outline" aria-label="Next hero slide"
            onClick={() => setSelected((index + 1) % slides.length)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

function PreviewBannerCard({
  banner,
  useMobileImage,
  badgeExtra,
  tall,
  onClick,
}: {
  banner: HomeBannerView;
  useMobileImage: boolean;
  badgeExtra?: string;
  tall?: boolean;
  onClick: () => void;
}) {
  const src = (useMobileImage && banner.mobileImageUrl) || banner.imageUrl;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative w-full overflow-hidden rounded-xl border border-border bg-muted text-left group",
        tall ? "h-44" : "h-28"
      )}
    >
      <HomepageMediaThumb
        srcPath={src}
        alt={banner.altText || banner.title || "Banner"}
        className="h-full w-full object-cover"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-2.5 text-white">
        {(banner.tag || badgeExtra) && (
          <div className="flex items-center gap-1 mb-0.5">
            {banner.tag && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-semibold">
                {banner.tag}
              </span>
            )}
            {badgeExtra && (
              <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px]">{badgeExtra}</span>
            )}
          </div>
        )}
        {banner.title && <p className="text-xs font-bold line-clamp-1">{banner.title}</p>}
        {(banner.offerPrefix || banner.highlight) && (
          <p className="text-[11px] font-medium opacity-95 line-clamp-1">
            {[banner.offerPrefix, banner.highlight].filter(Boolean).join(" ")}
          </p>
        )}
        {banner.subtitle && <p className="text-[11px] line-clamp-1">{banner.subtitle}</p>}
        {banner.ctaLabel && banner.action && (
          <span className="block truncate text-[10px] font-semibold underline">{banner.ctaLabel}</span>
        )}
      </div>
    </button>
  );
}

function PreviewTileCard({
  tile,
  compact,
  onClick,
}: {
  tile: HomeTileView;
  compact?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-border/80 bg-card overflow-hidden text-left hover:border-primary/40 flex flex-col"
    >
      {tile.imageUrl ? (
        <HomepageMediaThumb
          srcPath={tile.imageUrl}
          alt={tile.title}
          className={cn("w-full object-cover bg-muted", compact ? "h-16" : "h-20")}
        />
      ) : (
        <div
          className={cn(
            "w-full bg-muted/60 flex items-center justify-center text-muted-foreground",
            compact ? "h-16" : "h-20"
          )}
        >
          <Tag className="h-4 w-4" aria-hidden="true" />
        </div>
      )}
      <div className="p-2 space-y-0.5">
        <p className="text-[11px] font-semibold text-foreground line-clamp-1">{tile.title}</p>
        {tile.subtitle && (
          <p className="text-[10px] text-muted-foreground line-clamp-1">{tile.subtitle}</p>
        )}
        <div className="flex flex-wrap gap-1 text-[10px]">
          {tile.discountPercent !== null && (
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              Up to {tile.discountPercent}% off
            </span>
          )}
          {tile.startingPrice !== null && (
            <span className="text-muted-foreground">
              From {formatMoney(tile.startingPrice)}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
