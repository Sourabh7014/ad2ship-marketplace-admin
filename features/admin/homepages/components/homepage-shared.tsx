"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  ChevronsUpDown,
  ExternalLink,
  ImageIcon,
  ImageOff,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
  X,
} from "lucide-react";
import { AuthenticatedImage } from "@/components/admin/authenticated-media";
import { StatusBadge } from "@/components/admin/status-badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useUser } from "@/context/UserContext";
import useDebounce from "@/hooks/use-debounce";
import { parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { formatFileSize, type BadgeTone } from "@/lib/admin-format";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type {
  HomeMedia,
  HomeOption,
  HomeOptionType,
  HomePlatform,
  HomeUsage,
  HomeVersionState,
  SpanStatus,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import {
  classifyMediaSource,
  uploadHomepageMedia,
  validateHomepageImageFile,
} from "../homepage-media";

// ── Hydration-safe mount hook ───────────────────────────────────────────────

const subscribeNoop = () => () => {};

export function useClientMounted(): boolean {
  return React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
}

// ── Breadcrumbs ─────────────────────────────────────────────────────────────

export function HomepageBreadcrumbs({
  items,
}: {
  items: { label: string; href?: string }[];
}) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/admin/dashboard">Admin</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <React.Fragment key={`${item.label}-${index}`}>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {isLast || !item.href ? (
                  <BreadcrumbPage>{item.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={item.href}>{item.label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

// ── Status badges ───────────────────────────────────────────────────────────

const VERSION_STATE_META: Record<HomeVersionState, { label: string; tone: BadgeTone }> = {
  LIVE: { label: "Live", tone: "success" },
  DRAFT: { label: "Draft", tone: "warning" },
  SCHEDULED: { label: "Scheduled", tone: "info" },
  PAST: { label: "Past", tone: "neutral" },
};

export function VersionStateBadge({ state }: { state: HomeVersionState | string }) {
  const meta = VERSION_STATE_META[state as HomeVersionState] ?? {
    label: state,
    tone: "neutral" as BadgeTone,
  };
  return <StatusBadge label={meta.label} tone={meta.tone} pulse={state === "LIVE"} />;
}

const SPAN_STATUS_META: Record<SpanStatus, { label: string; tone: BadgeTone }> = {
  ACTIVE: { label: "Active", tone: "success" },
  SCHEDULED: { label: "Scheduled", tone: "info" },
  EXPIRED: { label: "Expired", tone: "warning" },
  INACTIVE: { label: "Off", tone: "neutral" },
};

export function SpanStatusBadge({ status }: { status: SpanStatus | string }) {
  const meta = SPAN_STATUS_META[status as SpanStatus] ?? {
    label: status,
    tone: "neutral" as BadgeTone,
  };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
}

export function PlatformBadge({ platform }: { platform: HomePlatform }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
        platform === "APP"
          ? "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
          : "border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
      )}
    >
      {platform === "APP" ? "Flutter App" : "Website"}
    </span>
  );
}

// ── Safe Media Renderer (never attaches admin JWT to /user/ or external) ────

export function HomepageMediaThumb({
  srcPath,
  alt,
  className,
  fallbackClassName,
  onClick,
}: {
  srcPath: string | null | undefined;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  onClick?: () => void;
}) {
  const classified = classifyMediaSource(srcPath);
  const [publicErrorPath, setPublicErrorPath] = React.useState<string | null>(null);

  if (classified.kind === "none" || !classified.src) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-border/70 bg-muted text-muted-foreground",
          fallbackClassName || className
        )}
      >
        <ImageOff className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  if (classified.kind === "admin") {
    return (
      <AuthenticatedImage
        srcPath={classified.src}
        alt={alt}
        className={className}
        fallbackClassName={fallbackClassName}
        onClick={onClick}
      />
    );
  }

  if (publicErrorPath === classified.src) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-lg border border-border/70 bg-muted text-muted-foreground",
          fallbackClassName || className
        )}
      >
        <ImageOff className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={classified.src}
      alt={alt}
      onClick={onClick}
      onError={() => setPublicErrorPath(classified.src)}
      className={cn(onClick && "cursor-zoom-in", className)}
    />
  );
}

// ── Image Upload / Replace Field ────────────────────────────────────────────

interface HomepageImageFieldProps {
  label: string;
  value: HomeMedia | null;
  /** Original saved media on the record so replacement stays reversible until submit. */
  initialMedia?: HomeMedia | null;
  onChange: (next: HomeMedia | null) => void;
  required?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  error?: string;
  hint?: string;
}

export function HomepageImageField({
  label,
  value,
  initialMedia,
  onChange,
  required,
  clearable = true,
  disabled,
  error,
  hint,
}: HomepageImageFieldProps) {
  const { user } = useUser();
  const canUpload = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const [lastFile, setLastFile] = React.useState<File | null>(null);

  const [uploading, setUploading] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [localPreview, setLocalPreview] = React.useState<string | null>(null);

  // Changing the preview must not abort the request that produced it.
  React.useEffect(() => {
    return () => {
      const controller = abortRef.current;
      abortRef.current = null;
      controller?.abort();
    };
  }, []);

  React.useEffect(() => {
    if (!localPreview) return;
    return () => URL.revokeObjectURL(localPreview);
  }, [localPreview]);

  const startUpload = async (file: File) => {
    if (abortRef.current || disabled || !canUpload) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLastFile(file);
    setUploadError(null);
    setUploading(true);
    setProgress(0);

    try {
      const validation = await validateHomepageImageFile(file);
      if (controller.signal.aborted) return;
      if (!validation.ok) {
        setUploadError(validation.error || "Invalid image file.");
        return;
      }

      setLocalPreview(URL.createObjectURL(file));
      const res = await uploadHomepageMedia(file, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (!controller.signal.aborted) {
        onChange(res.data);
        setLastFile(null);
      }
    } catch (err) {
      if (!controller.signal.aborted) setUploadError(parseAdminApiError(err).message);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLocalPreview(null);
        setUploading(false);
      }
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void startUpload(file);
  };

  const canRevert =
    initialMedia !== undefined && (value?.id ?? null) !== (initialMedia?.id ?? null);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          {label}
          {required && <span className="text-rose-500"> *</span>}
        </span>
        {canRevert && !disabled && !uploading && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setUploadError(null);
              onChange(initialMedia ?? null);
            }}
            className="h-7 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Revert image
          </Button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={handleFileInput}
        disabled={disabled || uploading || !canUpload}
        className="sr-only"
      />

      <div className="rounded-xl border border-border/80 bg-muted/25 p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-border bg-background flex items-center justify-center">
            {localPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={localPreview}
                alt="Uploading preview"
                className="h-full w-full object-contain"
              />
            ) : value ? (
              <HomepageMediaThumb
                srcPath={value.fileUrl || homepagesAdminService.getMediaFilePath(value.id)}
                alt={label}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px]">No image</span>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            {value ? (
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-foreground">
                  {value.width} × {value.height} px · {value.mimeType.replace("image/", "").toUpperCase()}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatFileSize(value.sizeBytes)} · Uploaded asset ready
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                JPG, PNG, or WebP up to 5 MiB. Uploaded securely to admin storage.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {canUpload ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || uploading}
                  onClick={() => inputRef.current?.click()}
                  className="h-8 gap-1.5 text-xs rounded-lg"
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {value ? "Replace image" : "Upload image"}
                </Button>
              ) : (
                <span className="text-[11px] text-amber-700 dark:text-amber-300">
                  Needs <code className="font-mono">homepage.content.manage</code> to upload new images.
                </span>
              )}

              {clearable && value && !disabled && !uploading && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onChange(null)}
                  className="h-8 gap-1 text-xs text-muted-foreground hover:text-destructive rounded-lg"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              )}

              {uploading && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => abortRef.current?.abort()}
                  className="h-8 text-xs text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                >
                  Cancel
                </Button>
              )}
            </div>
          </div>
        </div>

        {uploading && (
          <div className="space-y-1">
            <Progress value={progress} className="h-1.5" />
            <p className="text-xs text-muted-foreground tabular-nums">
              Uploading... {progress}%
            </p>
          </div>
        )}

        {uploadError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] px-2.5 py-2 text-xs text-[var(--admin-danger-fg)]">
            <span className="flex items-center gap-1.5 min-w-0">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="break-words">{uploadError}</span>
            </span>
            {lastFile && !disabled && !uploading && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void startUpload(lastFile)}
                className="h-7 px-2 text-xs gap-1 border-[var(--admin-danger-border)] text-[var(--admin-danger-fg)]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </Button>
            )}
          </div>
        )}
      </div>

      {error ? (
        <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-muted-foreground leading-relaxed">{hint}</p>
      ) : null}
    </div>
  );
}

// ── Searchable Option Picker (/admin/homepages/options/{type}) ──────────────

interface HomepageOptionPickerProps {
  optionType: HomeOptionType;
  platform?: HomePlatform;
  value: HomeOption | null;
  onChange: (next: HomeOption | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  clearable?: boolean;
  id?: string;
  className?: string;
}

export function HomepageOptionPicker({
  optionType,
  platform,
  value,
  onChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyText = "No matching options found.",
  disabled,
  clearable = true,
  id,
  className,
}: HomepageOptionPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const debounced = useDebounce(query.trim().slice(0, 100), 250);
  const requestSeqRef = React.useRef(0);
  const [settled, setSettled] = React.useState<{
    key: string;
    items: HomeOption[];
    error: AdminApiError | null;
  } | null>(null);

  const requestKey = open ? `${optionType}:${platform ?? ""}:${debounced}` : null;

  React.useEffect(() => {
    if (requestKey === null) return;
    let active = true;
    const seq = ++requestSeqRef.current;

    homepagesAdminService
      .searchOptions(optionType, {
        q: debounced || undefined,
        platform: optionType === "banner" ? platform : undefined,
        limit: 30,
      })
      .then((res) => {
        if (!active || seq !== requestSeqRef.current) return;
        setSettled({
          key: requestKey,
          items: res.data.options ?? [],
          error: null,
        });
      })
      .catch((err) => {
        if (!active || seq !== requestSeqRef.current) return;
        setSettled({
          key: requestKey,
          items: [],
          error: parseAdminApiError(err),
        });
      });

    return () => {
      active = false;
    };
  }, [requestKey, optionType, platform, debounced]);

  const loading = requestKey !== null && settled?.key !== requestKey;
  const items = settled?.key === requestKey ? settled.items : [];
  const loadError = settled?.key === requestKey ? settled.error : null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <div className={cn("relative", className)}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "w-full justify-between font-normal h-9 rounded-lg px-3 gap-2",
              clearable && value && "pr-14",
              !value && "text-muted-foreground"
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              {value?.imageUrl && (
                <HomepageMediaThumb
                  srcPath={value.imageUrl}
                  alt={value.label}
                  className="h-5 w-5 rounded object-cover shrink-0 border border-border"
                />
              )}
              <span className="truncate text-left">
                {value ? value.label : placeholder}
              </span>
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => onChange(null)}
            className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0 z-[70]"
      >
        <div className="relative border-b border-border">
          <Search
            className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            aria-hidden="true"
          />
          <Input
            autoFocus
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value.slice(0, 100))}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 border-0 pl-8 rounded-none shadow-none focus-visible:ring-0"
          />
        </div>
        <div role="listbox" className="max-h-72 overflow-y-auto p-1">
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Searching...
            </div>
          ) : loadError ? (
            <div className="px-3 py-3 text-xs text-[var(--admin-danger-fg)] space-y-1">
              <p className="font-medium">Could not load options</p>
              <p className="text-[11px]">{loadError.message}</p>
            </div>
          ) : items.length === 0 ? (
            <p className="px-3 py-3 text-xs text-muted-foreground">{emptyText}</p>
          ) : (
            items.map((item) => {
              const selected = value?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(item);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm cursor-pointer hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                    selected && "bg-muted"
                  )}
                >
                  <Check
                    className={cn("h-3.5 w-3.5 shrink-0", selected ? "opacity-100 text-primary" : "opacity-0")}
                    aria-hidden="true"
                  />
                  {item.imageUrl ? (
                    <HomepageMediaThumb
                      srcPath={item.imageUrl}
                      alt={item.label}
                      className="h-8 w-8 rounded-md object-cover shrink-0 border border-border"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-xs sm:text-sm">{item.label}</span>
                    {item.sublabel && (
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {item.sublabel}
                      </span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ── UsedBy Usage Panel ──────────────────────────────────────────────────────

export function HomepageUsagePanel({
  usedBy,
  entityLabel,
}: {
  usedBy: HomeUsage[];
  entityLabel: string;
}) {
  if (usedBy.length === 0) {
    return (
      <div className="rounded-xl border border-border/80 bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
        Not currently placed on any live, scheduled, or draft homepage.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-2">
      <p className="text-xs font-semibold text-foreground">
        Where this {entityLabel} is used ({usedBy.length})
      </p>
      <ul className="space-y-1.5">
        {usedBy.map((u, idx) => (
          <li
            key={`${u.platform}-${u.state}-${u.sectionKey}-${idx}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-card px-2.5 py-1.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <PlatformBadge platform={u.platform} />
              <VersionStateBadge state={u.state} />
              <span className="font-medium truncate">
                {u.sectionTitle || u.sectionKey}
              </span>
              <code className="text-[11px] font-mono text-muted-foreground">
                {u.sectionKey}
              </code>
            </div>
            <Link
              href={`/admin/homepages/${u.platform.toLowerCase()}`}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline shrink-0"
            >
              Open editor
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HomepageLoadingShell({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1600px] mx-auto" aria-busy="true" aria-label={label}>
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function InspectorField({
  label,
  name,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: React.ReactNode;
  name?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5 min-w-0", className)}>
      {label ? (
        <Label htmlFor={name} className="text-xs font-semibold">
          {label}
          {required ? <span className="text-[var(--admin-danger-fg)]"> *</span> : null}
        </Label>
      ) : null}
      {children}
      {error ? (
        <p className="text-xs font-medium text-[var(--admin-danger-fg)]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground leading-relaxed">{hint}</p>
      ) : null}
    </div>
  );
}
