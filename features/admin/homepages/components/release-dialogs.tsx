"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  History,
  Loader2,
  Rocket,
} from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  clientValidationError,
  getFieldErrorsMap,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import type {
  HomeDraft,
  HomePlatform,
  HomePlatformPath,
  HomeVersion,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import {
  formatIstDateTime,
  fromIstDateTimeLocalInput,
  isFutureTimestamp,
  nowIstDateTimeLocalInput,
} from "../homepage-dates";
import { platformToPath } from "../homepage-rules";
import { PlatformBadge } from "./homepage-shared";

// ── Create Draft Dialog ─────────────────────────────────────────────────────

export function CreateDraftDialog({
  open,
  onOpenChange,
  platform,
  liveVersion,
  fromVersion,
  onCreated,
  onResumeExisting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: HomePlatform;
  liveVersion: HomeVersion | null;
  fromVersion?: HomeVersion | null;
  onCreated: (draft: HomeDraft) => void;
  onResumeExisting?: () => void;
}) {
  const path: HomePlatformPath = platformToPath(platform);
  const [submitting, setSubmitting] = React.useState(false);
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);

  const sourceLabel = fromVersion
    ? `Copy arrangement from Version ${fromVersion.number}`
    : liveVersion
      ? `Copy current Live Version ${liveVersion.number}`
      : "Start a fresh empty draft (no live version published yet)";

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setApiError(null);
    try {
      const res = await homepagesAdminService.createDraft(path, fromVersion?.id);
      toast.success(res.message || "Draft created.");
      onCreated(res.data);
      onOpenChange(false);
    } catch (err) {
      setApiError(parseAdminApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Create Homepage Draft
            <PlatformBadge platform={platform} />
          </DialogTitle>
          <DialogDescription>{sourceLabel}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {apiError && <ErrorBanner error={apiError} />}
          {apiError?.code === "HOMEPAGE_DRAFT_EXISTS" && onResumeExisting && (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onResumeExisting();
                }}
              >
                Resume Existing Draft
              </Button>
            </div>
          )}
          <div className="rounded-xl border border-border/80 bg-muted/30 p-3 text-xs text-muted-foreground leading-relaxed">
            Changes stay inside this draft until you publish or schedule it. The{" "}
            {platform === "APP" ? "Website" : "Flutter App"} homepage will not be affected.
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" disabled={submitting} onClick={handleSubmit} className="gap-1.5">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Create Draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Publish Draft Dialog ────────────────────────────────────────────────────

export function PublishDraftDialog({
  open,
  onOpenChange,
  draft,
  clientBlockerCount,
  warningCount,
  onPublished,
  onConflictDetected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: HomeDraft;
  clientBlockerCount: number;
  warningCount: number;
  onPublished: (version: HomeVersion) => void;
  onConflictDetected?: () => void;
}) {
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);

  const visibleCount = draft.sections.filter((s) => s.isVisible).length;
  const hiddenCount = draft.sections.length - visibleCount;
  const path = platformToPath(draft.platform);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setApiError(null);
    try {
      const res = await homepagesAdminService.publish(path, {
        revision: draft.revision,
        note: note.trim() || undefined,
      });
      toast.success(res.message || "Published. The new homepage is live.");
      onPublished(res.data);
      onOpenChange(false);
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setApiError(parsed);
      if (parsed.code === "HOMEPAGE_DRAFT_CHANGED") {
        onConflictDetected?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!submitting) {
          if (!v) setApiError(null);
          onOpenChange(v);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Publish Homepage Now
            <PlatformBadge platform={draft.platform} />
          </DialogTitle>
          <DialogDescription>
            Draft v{draft.number} · Saved Revision {draft.revision}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handlePublish} className="space-y-4">
          {apiError && <ErrorBanner error={apiError} />}

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
            <p className="font-semibold flex items-center gap-1.5">
              <Rocket className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Immediate live release to {draft.platform === "APP" ? "Flutter App" : "Customer Website"}
            </p>
            <p className="leading-relaxed">
              Publishing will replace the live homepage immediately ({visibleCount} visible section
              {visibleCount === 1 ? "" : "s"}
              {hiddenCount > 0 ? `, ${hiddenCount} hidden` : ""}).
            </p>
          </div>

          {(clientBlockerCount > 0 || warningCount > 0) && (
            <div className="rounded-xl border border-border bg-[var(--admin-surface-subtle)] p-3 text-xs space-y-1">
              {clientBlockerCount > 0 && (
                <p className="font-medium text-[var(--admin-danger-fg)] flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {clientBlockerCount} validation issue{clientBlockerCount === 1 ? "" : "s"} detected — server will block release until resolved.
                </p>
              )}
              {warningCount > 0 && (
                <p className="text-[var(--admin-warning-fg)] flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {warningCount} preview warning{warningCount === 1 ? "" : "s"} — shoppers may not see affected items.
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="publish-note" className="text-xs font-semibold">
              Release note <span className="text-muted-foreground font-normal">(optional, max 500 chars)</span>
            </label>
            <Textarea
              id="publish-note"
              value={note}
              maxLength={500}
              rows={3}
              disabled={submitting}
              placeholder="e.g. Festive wedding edit launch"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="gap-1.5">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
              Confirm & Publish Live
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Schedule Draft Dialog ───────────────────────────────────────────────────

export function ScheduleDraftDialog({
  open,
  onOpenChange,
  draft,
  existingSchedule,
  onScheduled,
  onConflictDetected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: HomeDraft;
  existingSchedule: HomeVersion | null;
  onScheduled: (version: HomeVersion) => void;
  onConflictDetected?: () => void;
}) {
  const [publishAtLocal, setPublishAtLocal] = React.useState(() =>
    nowIstDateTimeLocalInput(60)
  );
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);

  const path = platformToPath(draft.platform);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const iso = fromIstDateTimeLocalInput(publishAtLocal);
    if (!iso || !isFutureTimestamp(iso)) {
      setFieldErrors({ publishAt: "Choose a future date and time in IST." });
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setApiError(null);
    try {
      const res = await homepagesAdminService.schedule(path, {
        revision: draft.revision,
        publishAt: iso,
        note: note.trim() || undefined,
      });
      toast.success(res.message || "Homepage scheduled.");
      onScheduled(res.data);
      onOpenChange(false);
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setApiError(parsed);
      setFieldErrors(getFieldErrorsMap(parsed));
      if (parsed.code === "HOMEPAGE_DRAFT_CHANGED") {
        onConflictDetected?.();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!submitting) {
          if (!v) {
            setApiError(null);
            setFieldErrors({});
          }
          onOpenChange(v);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Schedule Homepage Release
            <PlatformBadge platform={draft.platform} />
          </DialogTitle>
          <DialogDescription>
            Draft v{draft.number} · Saved Revision {draft.revision}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSchedule} className="space-y-4">
          {apiError && <ErrorBanner error={apiError} />}

          {existingSchedule && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">
                Version {existingSchedule.number} is already scheduled for{" "}
                {formatIstDateTime(existingSchedule.publishAt)}.
              </p>
              <p>
                Only one schedule per platform is allowed. Cancel the pending schedule before scheduling this draft.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 px-3.5 py-2.5 text-xs text-blue-800 dark:text-blue-300 leading-relaxed">
            The current live homepage remains visible until the scheduled IST time. The server validates sections, banners, and campaign windows for that scheduled time.
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-publish-at" className="text-xs font-semibold">
              Publish time (Asia/Kolkata · IST) <span className="text-rose-500">*</span>
            </label>
            <Input
              id="schedule-publish-at"
              type="datetime-local"
              value={publishAtLocal}
              disabled={submitting}
              onChange={(e) => {
                setPublishAtLocal(e.target.value);
                setFieldErrors({});
              }}
            />
            {fieldErrors.publishAt && (
              <p className="text-xs font-medium text-[var(--admin-danger-fg)]">
                {fieldErrors.publishAt}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-note" className="text-xs font-semibold">
              Release note <span className="text-muted-foreground font-normal">(optional, max 500 chars)</span>
            </label>
            <Textarea
              id="schedule-note"
              value={note}
              maxLength={500}
              rows={3}
              disabled={submitting}
              placeholder="e.g. Weekend sale midnight go-live"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="gap-1.5">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
              )}
              Schedule Release
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Cancel Schedule Dialog ──────────────────────────────────────────────────

export function CancelScheduleDialog({
  open,
  onOpenChange,
  platform,
  scheduled,
  hasDraft,
  onCancelled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: HomePlatform;
  scheduled: HomeVersion;
  hasDraft: boolean;
  onCancelled: (draft: HomeDraft) => void;
}) {
  const path = platformToPath(platform);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Cancel scheduled v${scheduled.number} (${platform === "APP" ? "App" : "Website"})?`}
      description={`Scheduled for ${formatIstDateTime(scheduled.publishAt)}`}
      submitLabel="Cancel Schedule"
      tone="warning"
      size="sm"
      notice={
        hasDraft
          ? "Another draft already exists on this platform. Cancelling a schedule turns it back into the draft and is refused while a separate draft exists."
          : "This cancels the pending release and restores Version " +
            scheduled.number +
            " back to an editable draft."
      }
      onSubmit={async () => {
        const res = await homepagesAdminService.cancelSchedule(path);
        toast.success(res.message || "Schedule cancelled. Version restored to draft.");
        onCancelled(res.data);
      }}
    />
  );
}

// ── Rollback Version Dialog ─────────────────────────────────────────────────

export function RollbackVersionDialog({
  open,
  onOpenChange,
  platform,
  version,
  scheduledVersion,
  onRolledBack,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: HomePlatform;
  version: HomeVersion;
  scheduledVersion?: HomeVersion | null;
  onRolledBack: (newLive: HomeVersion) => void;
}) {
  const [reason, setReason] = React.useState("");
  const path = platformToPath(platform);

  return (
    <FormDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setReason("");
        onOpenChange(v);
      }}
      title={`Restore Version ${version.number} as Live?`}
      description={`Platform: ${platform === "APP" ? "Flutter App" : "Website"} · Originally published ${formatIstDateTime(version.publishAt)}`}
      submitLabel="Restore Live Now"
      tone="warning"
      notice={
        <div className="space-y-1.5">
          <p>
            Creates a new live version using the section arrangement from v{version.number}. Shoppers will see current prices, current stock, and active library assets — orders and inventory are never rewound.
          </p>
          {scheduledVersion && (
            <p className="font-semibold text-amber-800 dark:text-amber-200">
              Note: Version {scheduledVersion.number} is still scheduled for{" "}
              {formatIstDateTime(scheduledVersion.publishAt)} and will take over at that time unless cancelled.
            </p>
          )}
        </div>
      }
      onSubmit={async () => {
        const trimmed = reason.trim();
        if (!trimmed) {
          throw clientValidationError({ reason: "Enter a reason for restoring this layout." });
        }
        const res = await homepagesAdminService.rollback(path, {
          versionId: version.id,
          reason: trimmed,
        });
        toast.success(res.message || `Restored v${version.number} as live.`);
        onRolledBack(res.data);
      }}
    >
      <FormField label="Reason for rollback" name="reason" required hint="Recorded in the admin audit log and version note (max 500 characters).">
        <Textarea
          id="reason"
          value={reason}
          maxLength={500}
          rows={3}
          placeholder="e.g. Incorrect hero banner on v4"
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}

export function VersionHistoryLink({ platform }: { platform: HomePlatform }) {
  const path = platformToPath(platform);
  return (
    <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-lg">
      <Link href={`/admin/homepages/${path}/versions`}>
        <History className="h-3.5 w-3.5" aria-hidden="true" />
        Version history
      </Link>
    </Button>
  );
}
