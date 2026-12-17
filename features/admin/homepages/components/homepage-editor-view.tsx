"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  FilePlus2,
  Globe,
  GripVertical,
  History,
  Layers,
  Loader2,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  SlidersHorizontal,
  Smartphone,
  Trash2,
} from "lucide-react";
import { ErrorBanner } from "@/components/admin/error-banner";
import { FormDialog } from "@/components/admin/form-dialog";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUser } from "@/context/UserContext";
import { notifyAdminApiError, parseAdminApiError, type AdminApiError } from "@/lib/admin-api";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";
import type {
  CreateHomeItemInput,
  CreateHomeSectionInput,
  HomeDraft,
  HomeDraftGroupItem,
  HomeDraftItem,
  HomeDraftSection,
  HomeTabSetting,
  HomeIssue,
  HomeOption,
  HomepagesOverviewResponse,
  HomePlatform,
  UpdateHomeItemInput,
  UpdateHomeSectionInput,
} from "@/types/homepages";
import { homepagesAdminService } from "../api.service";
import { formatIstDateTime } from "../homepage-dates";
import { DraftMutationController } from "../homepage-draft-queue";
import {
  findSectionRule,
  getSectionUiMeta,
  getSectionValidationSummary,
  MAX_HOME_SECTIONS,
  platformToPath,
} from "../homepage-rules";
import { AddSectionDialog } from "./add-section-dialog";
import { HomepageCanvas, type EditorSelection } from "./homepage-canvas";
import { HomepageInspector } from "./homepage-inspector";
import {
  HomepageBreadcrumbs,
  HomepageLoadingShell,
  PlatformBadge,
  useClientMounted,
} from "./homepage-shared";
import {
  CancelScheduleDialog,
  CreateDraftDialog,
  PublishDraftDialog,
  ScheduleDraftDialog,
} from "./release-dialogs";
import { SectionTypeIcon } from "./section-thumbnails";
import { ServerPreviewPane } from "./server-preview-pane";

type WorkspaceCenterTab = "canvas" | "preview";

export function HomepageEditorView({ platform }: { platform: HomePlatform }) {
  return <HomepageEditorInner key={platform} platform={platform} />;
}

function HomepageEditorInner({ platform }: { platform: HomePlatform }) {
  const router = useRouter();
  const mounted = useClientMounted();
  const { user } = useUser();

  const canRead = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_READ);
  const canManage = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_MANAGE);
  const canManageContent = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_CONTENT);
  const canPublish = hasAdminPermission(user, ADMIN_PERMISSIONS.HOMEPAGE_PUBLISH);

  const path = platformToPath(platform);
  const otherPath = platform === "APP" ? "web" : "app";

  // Remote loaded states scoped by platform
  const [reloadTick, setReloadTick] = React.useState(0);
  const [settledTick, setSettledTick] = React.useState(-1);
  const [loadError, setLoadError] = React.useState<AdminApiError | null>(null);
  const [overview, setOverview] = React.useState<HomepagesOverviewResponse | null>(null);
  const [draft, setDraft] = React.useState<HomeDraft | null>(null);
  const [tabs, setTabs] = React.useState<HomeTabSetting[]>([]);
  const [couponOptionsById, setCouponOptionsById] = React.useState<Record<string, HomeOption>>({});

  // Workspace UI states
  const [centerTab, setCenterTab] = React.useState<WorkspaceCenterTab>("canvas");
  const [outlineSearch, setOutlineSearch] = React.useState("");
  const [selection, setSelection] = React.useState<EditorSelection | null>(null);
  const [dirtyTargetKey, setDirtyTargetKey] = React.useState<string | null>(null);
  const [pendingAction, setPendingAction] = React.useState<(() => void) | null>(null);
  const [mutationBusy, setMutationBusy] = React.useState(false);

  // Conflict / dialogs / responsive drawers
  const [conflictBanner, setConflictBanner] = React.useState<string | null>(null);
  const [conflictLatestDraft, setConflictLatestDraft] = React.useState<HomeDraft | null>(null);
  const [addSectionOpen, setAddSectionOpen] = React.useState(false);
  const [createDraftOpen, setCreateDraftOpen] = React.useState(false);
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [scheduleOpen, setScheduleOpen] = React.useState(false);
  const [cancelScheduleOpen, setCancelScheduleOpen] = React.useState(false);
  const [deleteSectionTarget, setDeleteSectionTarget] = React.useState<HomeDraftSection | null>(null);
  const [deleteItemTarget, setDeleteItemTarget] = React.useState<{
    sectionId: string;
    item: HomeDraftItem | HomeDraftGroupItem;
    isGroupChild?: boolean;
  } | null>(null);

  const [mobileOutlineOpen, setMobileOutlineOpen] = React.useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = React.useState(false);
  const [serverIssues, setServerIssues] = React.useState<HomeIssue[]>([]);
  const [dragSectionId, setDragSectionId] = React.useState<string | null>(null);
  const [hoverSectionId, setHoverSectionId] = React.useState<string | null>(null);

  const draftRef = React.useRef<HomeDraft | null>(null);
  const activePlatformRef = React.useRef<HomePlatform>(platform);
  const preserveSelOnLoadRef = React.useRef(false);
  const sectionRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const queueRef = React.useRef<DraftMutationController | null>(null);

  React.useEffect(() => {
    draftRef.current = draft;
    activePlatformRef.current = platform;
  }, [draft, platform]);

  const getQueue = React.useCallback(() => {
    if (!queueRef.current || queueRef.current.platform !== path) {
      queueRef.current = new DraftMutationController(
        path,
        () => draftRef.current?.revision ?? null
      );
    }
    return queueRef.current;
  }, [path]);

  React.useEffect(() => {
    if (!mounted || !canRead) return;
    let active = true;
    const currentTick = reloadTick;
    const targetPlatform = platform;
    const targetPath = platformToPath(targetPlatform);

    Promise.all([
      homepagesAdminService.overview(),
      homepagesAdminService.getDraft(targetPath),
      targetPlatform === "APP"
        ? homepagesAdminService.getTabs()
        : Promise.resolve(null),
    ])
      .then(([ovRes, draftRes, tabsRes]) => {
        if (!active || activePlatformRef.current !== targetPlatform) return;
        setOverview(ovRes.data);
        const loadedDraft = draftRes.data;
        setDraft(loadedDraft);
        setLoadError(null);
        getQueue().clearHalt();
        setConflictBanner(null);
        setConflictLatestDraft(null);

        setTabs(tabsRes?.data.tabs ?? []);

        const shouldPreserve = preserveSelOnLoadRef.current;
        preserveSelOnLoadRef.current = false;
        if (loadedDraft) {
          setSelection((prev) => {
            if (shouldPreserve && prev) {
              const sec = loadedDraft.sections.find((s) => s.id === prev.sectionId);
              if (sec) return prev;
            }
            return loadedDraft.sections[0]
              ? { kind: "section", sectionId: loadedDraft.sections[0].id }
              : null;
          });
        } else {
          setSelection(null);
        }
        setSettledTick(currentTick);
      })
      .catch((err) => {
        if (!active || activePlatformRef.current !== targetPlatform) return;
        preserveSelOnLoadRef.current = false;
        setLoadError(parseAdminApiError(err));
        setSettledTick(currentTick);
      });

    return () => {
      active = false;
    };
  }, [mounted, canRead, platform, reloadTick, getQueue]);

  const loading = mounted && canRead && settledTick !== reloadTick;

  const loadWorkspace = React.useCallback(
    (opts?: { preserveSelection?: boolean }) => {
      preserveSelOnLoadRef.current = Boolean(opts?.preserveSelection);
      setReloadTick((t) => t + 1);
    },
    []
  );

  // Warn before browser tab close / reload when inspector has unsaved changes
  React.useEffect(() => {
    if (!dirtyTargetKey) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirtyTargetKey]);

  // Warm public coupon labels for COUPON_STRIP display
  React.useEffect(() => {
    if (!mounted || !canRead || !draft) return;
    const hasCoupons = draft.sections.some((s) => s.type === "COUPON_STRIP");
    if (!hasCoupons) return;
    let active = true;
    homepagesAdminService
      .searchOptions("coupon", { limit: 50 })
      .then((res) => {
        if (!active) return;
        const map: Record<string, HomeOption> = {};
        for (const opt of res.data.options ?? []) {
          map[opt.id] = opt;
        }
        setCouponOptionsById(map);
      })
      .catch(() => {
        // Non-fatal; COUPON items fall back to saved targetId label
      });
    return () => {
      active = false;
    };
  }, [mounted, canRead, draft]);

  // Refresh overview status on focus
  React.useEffect(() => {
    if (!mounted || !canRead) return;
    let request = 0;
    const onFocus = () => {
      const current = ++request;
      const isCurrent = () => current === request && activePlatformRef.current === platform;
      homepagesAdminService
        .overview()
        .then((res) => {
          if (isCurrent()) setOverview(res.data);
        })
        .catch(() => {});
      if (platform === "APP") {
        homepagesAdminService
          .getTabs()
          .then((res) => {
            if (isCurrent()) setTabs(res.data.tabs);
          })
          .catch(() => {});
      }
    };
    window.addEventListener("focus", onFocus);
    return () => {
      request++;
      window.removeEventListener("focus", onFocus);
    };
  }, [mounted, canRead, platform]);

  const guardUnsavedThen = (action: () => void) => {
    if (dirtyTargetKey) {
      setPendingAction(() => action);
      return;
    }
    action();
  };

  const applyReturnedDraft = (nextDraft: HomeDraft, nextSel?: EditorSelection | null) => {
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    setConflictBanner(null);
    setConflictLatestDraft(null);
    getQueue().clearHalt();
    if (nextSel !== undefined) {
      setSelection(nextSel);
    } else {
      setSelection((prev) => {
        if (!prev) {
          return nextDraft.sections[0]
            ? { kind: "section", sectionId: nextDraft.sections[0].id }
            : null;
        }
        const sec = nextDraft.sections.find((s) => s.id === prev.sectionId);
        if (!sec) {
          return nextDraft.sections[0]
            ? { kind: "section", sectionId: nextDraft.sections[0].id }
            : null;
        }
        if (prev.kind === "item") {
          const exists =
            sec.items.some((i) => i.id === prev.itemId) ||
            sec.items.some((g) => g.children.some((c) => c.id === prev.itemId));
          if (!exists) return { kind: "section", sectionId: sec.id };
        }
        return prev;
      });
    }
  };

  const handleConflictError = async (errMsg?: string) => {
    setConflictBanner(
      errMsg ||
        "Another session updated this draft. Queued writes have stopped so neither session overwrites the other."
    );
    try {
      const latest = await homepagesAdminService.getDraft(path);
      if (latest.data && activePlatformRef.current === platform) {
        setConflictLatestDraft(latest.data);
      }
    } catch {
      // User can still reload manually
    }
  };

  const enqueueDraftMutation = async (
    task: (revision: number) => Promise<{ data: HomeDraft; message: string }>,
    options?: {
      successToast?: string;
      nextSelection?: (returned: HomeDraft) => EditorSelection | null | undefined;
    }
  ) => {
    setMutationBusy(true);
    try {
      const res = await getQueue().enqueue(task, {
        onConflict: async (err) => {
          await handleConflictError(err?.message);
        },
        onNoDraft: () => {
          toast.error("Draft no longer exists. Reloading workspace.");
          void loadWorkspace();
        },
      });
      if (activePlatformRef.current !== platform) return;
      const nextSel = options?.nextSelection ? options.nextSelection(res.data) : undefined;
      applyReturnedDraft(res.data, nextSel);
      if (options?.successToast) toast.success(options.successToast);
    } finally {
      setMutationBusy(false);
    }
  };

  const handleAddSection = async (payload: CreateHomeSectionInput) => {
    const beforeIds = new Set((draftRef.current?.sections ?? []).map((s) => s.id));
    await enqueueDraftMutation(
      (rev) => homepagesAdminService.addSection(path, { ...payload, revision: rev }),
      {
        successToast: "Section added to draft.",
        nextSelection: (returned) => {
          const added = returned.sections.find((s) => !beforeIds.has(s.id));
          return added ? { kind: "section", sectionId: added.id } : null;
        },
      }
    );
  };

  const handleSaveSection = async (sectionId: string, patch: UpdateHomeSectionInput) => {
    await enqueueDraftMutation(
      (rev) => homepagesAdminService.updateSection(path, sectionId, { ...patch, revision: rev }),
      { successToast: "Section saved." }
    );
    setDirtyTargetKey(null);
  };

  const handleToggleSectionVisibility = async (section: HomeDraftSection) => {
    if (!canManage || mutationBusy) return;
    try {
      await enqueueDraftMutation(
        (rev) =>
          homepagesAdminService.updateSection(path, section.id, {
            revision: rev,
            isVisible: !section.isVisible,
          }),
        {
          successToast: !section.isVisible ? "Section shown." : "Section hidden.",
        }
      );
    } catch (err) {
      notifyAdminApiError(parseAdminApiError(err));
    }
  };

  const handleReorderSections = async (orderedIds: string[]) => {
    if (!canManage || mutationBusy) return;
    try {
      await enqueueDraftMutation(
        (rev) => homepagesAdminService.reorderSections(path, rev, orderedIds),
        { successToast: "Section order saved." }
      );
    } catch (err) {
      notifyAdminApiError(parseAdminApiError(err));
    }
  };

  const handleCreateItem = async (sectionId: string, payload: CreateHomeItemInput) => {
    await enqueueDraftMutation(
      (rev) => homepagesAdminService.addItem(path, sectionId, { ...payload, revision: rev }),
      {
        successToast: "Item added.",
        nextSelection: (returned) => {
          const sec = returned.sections.find((s) => s.id === sectionId);
          if (!sec) return null;
          if (payload.parentId) {
            const grp = sec.items.find((g) => g.id === payload.parentId);
            const newestChild = grp?.children[grp.children.length - 1];
            return newestChild
              ? {
                  kind: "item",
                  sectionId,
                  itemId: newestChild.id,
                  parentGroupId: payload.parentId,
                }
              : { kind: "section", sectionId };
          }
          const newest = sec.items[sec.items.length - 1];
          return newest ? { kind: "item", sectionId, itemId: newest.id } : { kind: "section", sectionId };
        },
      }
    );
  };

  const handleSaveItem = async (
    sectionId: string,
    itemId: string,
    patch: UpdateHomeItemInput
  ) => {
    await enqueueDraftMutation(
      (rev) =>
        homepagesAdminService.updateItem(path, sectionId, itemId, { ...patch, revision: rev }),
      { successToast: "Item updated." }
    );
    setDirtyTargetKey(null);
  };

  const handleReorderItems = async (sectionId: string, orderedIds: string[]) => {
    if (!canManage || mutationBusy) return;
    try {
      await enqueueDraftMutation(
        (rev) => homepagesAdminService.reorderItems(path, sectionId, rev, orderedIds),
        { successToast: "Item order saved." }
      );
    } catch (err) {
      notifyAdminApiError(parseAdminApiError(err));
    }
  };

  const handleSelectWithGuard = (sel: EditorSelection) => {
    guardUnsavedThen(() => {
      setSelection(sel);
      setMobileOutlineOpen(false);
      // Scroll canvas card into view smoothly on section selection
      const el = sectionRefs.current[sel.sectionId];
      if (el && centerTab === "canvas") {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      if (typeof window !== "undefined" && window.innerWidth < 1280) {
        setMobileInspectorOpen(true);
      }
    });
  };

  const moveSectionByDelta = (index: number, delta: -1 | 1) => {
    if (!draft) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= draft.sections.length) return;
    const ids = draft.sections.map((s) => s.id);
    const [picked] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, picked);
    void handleReorderSections(ids);
  };

  const handleDropSection = (targetSectionId: string) => {
    const srcId = dragSectionId;
    setDragSectionId(null);
    setHoverSectionId(null);
    if (!srcId || !draft || srcId === targetSectionId || mutationBusy) return;
    const ids = draft.sections.map((s) => s.id);
    const fromIdx = ids.indexOf(srcId);
    const toIdx = ids.indexOf(targetSectionId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [picked] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, picked);
    void handleReorderSections(ids);
  };

  if (!mounted || !user) {
    return <HomepageLoadingShell />;
  }

  if (!canRead) {
    return (
      <PermissionRequiredCard
        permission="homepage.read"
        description={`to open the ${platform === "APP" ? "App" : "Website"} homepage editor.`}
      />
    );
  }

  const platformSummary = overview?.homepages.find((h) => h.platform === platform) ?? null;
  const sectionRules = overview?.sectionTypes ?? [];

  // Aggregate client validation counts for visible sections
  let clientBlockerCount = 0;
  let clientWarningCount = 0;
  if (draft) {
    for (const s of draft.sections) {
      const rule = findSectionRule(sectionRules, draft.platform, s.type);
      const summary = getSectionValidationSummary(draft.platform, s, draft.sections, rule);
      if (s.isVisible) {
        clientBlockerCount += summary.errors.length;
      }
      clientWarningCount += summary.warnings.length;
    }
  }
  const serverBlockerCount = serverIssues.filter((i) => i.level === "ERROR").length;
  const serverWarningCount = serverIssues.filter((i) => i.level === "WARNING").length;
  const effectiveBlockers = Math.max(clientBlockerCount, serverBlockerCount);
  const effectiveWarnings = Math.max(clientWarningCount, serverWarningCount);

  const filteredSections = (draft?.sections ?? []).filter((s) => {
    const q = outlineSearch.trim().toLowerCase();
    if (!q) return true;
    const meta = getSectionUiMeta(s.type);
    return `${s.title ?? ""} ${s.key} ${s.type} ${meta?.label ?? ""}`.toLowerCase().includes(q);
  });

  const outlinePanel = draft ? (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-border/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="text-xs font-semibold">Sections</span>
            <Badge
              variant={draft.sections.length >= MAX_HOME_SECTIONS ? "destructive" : "secondary"}
              className="text-[10px]"
            >
              {draft.sections.length}/{MAX_HOME_SECTIONS}
            </Badge>
          </div>
          {canManage && (
            <Button
              type="button"
              size="sm"
              disabled={draft.sections.length >= MAX_HOME_SECTIONS || mutationBusy}
              onClick={() => setAddSectionOpen(true)}
              className="h-7 text-xs gap-1 px-2"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </Button>
          )}
        </div>

        <div className="relative">
          <Search
            className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5"
            aria-hidden="true"
          />
          <Input
            id="homepage-outline-filter"
            name="outlineSearch"
            aria-label="Filter sections outline"
            value={outlineSearch}
            onChange={(e) => setOutlineSearch(e.target.value)}
            placeholder="Filter outline..."
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {filteredSections.map((s) => {
          const trueIndex = draft.sections.findIndex((orig) => orig.id === s.id);
          const rule = findSectionRule(sectionRules, draft.platform, s.type);
          const meta = getSectionUiMeta(s.type);
          const summary = getSectionValidationSummary(draft.platform, s, draft.sections, rule);
          const selected = selection?.sectionId === s.id;

          return (
            <div
              key={s.id}
              draggable={canManage && !mutationBusy && !outlineSearch.trim()}
              onDragStart={() => setDragSectionId(s.id)}
              onDragOver={(e) => {
                if (dragSectionId && dragSectionId !== s.id) {
                  e.preventDefault();
                  setHoverSectionId(s.id);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropSection(s.id);
              }}
              onDragEnd={() => {
                setDragSectionId(null);
                setHoverSectionId(null);
              }}
              className={cn(
                "rounded-lg border p-2 transition-all space-y-1.5",
                selected
                  ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                  : "border-border/70 bg-card hover:border-border",
                hoverSectionId === s.id && "border-dashed border-primary bg-primary/10",
                !s.isVisible && "opacity-75"
              )}
            >
              <button
                type="button"
                onClick={() => handleSelectWithGuard({ kind: "section", sectionId: s.id })}
                className="w-full text-left flex items-start gap-2 focus-visible:outline-none"
              >
                {canManage && !outlineSearch.trim() && (
                  <GripVertical
                    className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0 mt-0.5 cursor-grab"
                    aria-hidden="true"
                  />
                )}
                <SectionTypeIcon
                  type={s.type}
                  className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {trueIndex + 1}. {s.title || meta?.label || s.type}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {meta?.label ?? s.type} · {s.items.length} item{s.items.length === 1 ? "" : "s"}
                  </p>
                </div>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-1 pl-1">
                <div className="flex flex-wrap items-center gap-1">
                  {!s.isVisible && (
                    <Badge variant="secondary" className="text-[9px] px-1 py-0">
                      Hidden
                    </Badge>
                  )}
                  {s.deliveryType && (
                    <Badge variant="outline" className="text-[9px] px-1 py-0">
                      {s.deliveryType === "SAME_DAY" ? "Quick Drop" : "Standard"}
                    </Badge>
                  )}
                  {s.tab && (
                    <Badge variant="outline" className="text-[9px] px-1 py-0">
                      {s.tab.key}
                    </Badge>
                  )}
                  {(s.startsAt || s.endsAt) && (
                    <Badge variant="secondary" className="text-[9px] px-1 py-0">
                      Timed
                    </Badge>
                  )}
                  {summary.errors.length > 0 && (
                    <Badge variant="destructive" className="text-[9px] px-1 py-0">
                      {summary.errors.length} issue{summary.errors.length === 1 ? "" : "s"}
                    </Badge>
                  )}
                </div>

                {canManage && (
                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      disabled={mutationBusy}
                      onClick={() => void handleToggleSectionVisibility(s)}
                      aria-label={s.isVisible ? `Hide ${s.key}` : `Show ${s.key}`}
                    >
                      {s.isVisible ? (
                        <Eye className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <EyeOff className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      disabled={trueIndex === 0 || mutationBusy}
                      onClick={() => moveSectionByDelta(trueIndex, -1)}
                      aria-label={`Move ${s.key} up`}
                    >
                      <ArrowUp className="h-3 w-3" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      disabled={trueIndex === draft.sections.length - 1 || mutationBusy}
                      onClick={() => moveSectionByDelta(trueIndex, 1)}
                      aria-label={`Move ${s.key} down`}
                    >
                      <ArrowDown className="h-3 w-3" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-[var(--admin-danger-fg)] hover:bg-[var(--admin-danger-bg)] hover:text-[var(--admin-danger-fg)]"
                      disabled={mutationBusy}
                      onClick={() => setDeleteSectionTarget(s)}
                      aria-label={`Delete ${s.key}`}
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {filteredSections.length === 0 && (
          <p className="p-4 text-center text-xs text-muted-foreground">
            {outlineSearch.trim()
              ? <>No sections match &ldquo;{outlineSearch}&rdquo;.</>
              : "No sections added yet."}
          </p>
        )}
      </div>
    </div>
  ) : null;

  const inspectorPanel = draft ? (
    <HomepageInspector
      draft={draft}
      sectionRules={sectionRules}
      tabs={tabs}
      selection={selection}
      canManage={canManage}
      canManageContent={canManageContent}
      mutationBusy={mutationBusy}
      couponOptionsById={couponOptionsById}
      onSaveSection={handleSaveSection}
      onCreateItem={handleCreateItem}
      onSaveItem={handleSaveItem}
      onDeleteSection={(s) => setDeleteSectionTarget(s)}
      onDeleteItem={(sectionId, item, isGroupChild) =>
        setDeleteItemTarget({ sectionId, item, isGroupChild })
      }
      onDirtyChange={setDirtyTargetKey}
      onCancelNewItem={(sectionId) =>
        setSelection({ kind: "section", sectionId })
      }
    />
  ) : null;

  return (
    <div className="p-4 sm:p-6 space-y-4 pb-10 max-w-[1600px] mx-auto">
      <HomepageBreadcrumbs
        items={[
          { label: "Homepage", href: "/admin/homepages" },
          { label: platform === "APP" ? "App Editor" : "Website Editor" },
        ]}
      />

      {/* Sticky Workspace Header */}
      <div className="sticky top-16 z-20 rounded-xl border border-border bg-card px-4 py-2.5 shadow-[var(--admin-card-shadow)] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <PlatformBadge platform={platform} />
            <h1 className="text-base font-semibold tracking-tight text-foreground">
              {platform === "APP" ? "Flutter App Homepage Editor" : "Customer Website Homepage Editor"}
            </h1>
            {draft && (
              <Badge variant="outline" className="text-[11px] font-mono">
                Draft v{draft.number} · rev {draft.revision}
              </Badge>
            )}
            {platformSummary?.live && (
              <Badge variant="success" className="text-[11px]">
                Live v{platformSummary.live.number}
              </Badge>
            )}
            {platformSummary?.scheduled && (
              <Badge variant="warning" className="text-[11px] gap-1">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                Scheduled v{platformSummary.scheduled.number}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Save / Conflict Status Pill */}
            {draft && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium",
                  conflictBanner
                    ? "border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger-fg)]"
                    : mutationBusy
                      ? "border-[var(--admin-info-border)] bg-[var(--admin-info-bg)] text-[var(--admin-info-fg)]"
                      : dirtyTargetKey
                        ? "border-[var(--admin-warning-border)] bg-[var(--admin-warning-bg)] text-[var(--admin-warning-fg)]"
                        : "border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success-fg)]"
                )}
              >
                {conflictBanner ? (
                  <>
                    <AlertCircle className="h-3 w-3" aria-hidden="true" />
                    Conflict detected
                  </>
                ) : mutationBusy ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Saving...
                  </>
                ) : dirtyTargetKey ? (
                  <>
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    Unsaved edits
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Saved (rev {draft.revision})
                  </>
                )}
              </span>
            )}

            {/* Switch Platform safely with unsaved guard */}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5"
              onClick={() =>
                guardUnsavedThen(() => router.push(`/admin/homepages/${otherPath}`))
              }
            >
              {platform === "APP" ? (
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Switch to {platform === "APP" ? "Website" : "App"}
            </Button>

            <Button type="button" size="sm" variant="outline" asChild className="h-8 text-xs gap-1.5">
              <Link href={`/admin/homepages/${path}/versions`}>
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                History
              </Link>
            </Button>

            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={loading}
              onClick={() => guardUnsavedThen(() => void loadWorkspace({ preserveSelection: true }))}
              className="h-8 w-8"
              aria-label="Reload draft from server"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
            </Button>

            {draft && canPublish && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(dirtyTargetKey) || Boolean(conflictBanner) || mutationBusy}
                  onClick={() => setScheduleOpen(true)}
                  className="h-8 text-xs gap-1"
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Schedule
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={Boolean(dirtyTargetKey) || Boolean(conflictBanner) || mutationBusy}
                  onClick={() => setPublishOpen(true)}
                  className="h-8 text-xs gap-1"
                >
                  <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                  Publish Now
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Sub-toolbar: Validation badge + Mobile Drawers + Canvas/Preview tabs */}
        {draft && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                value={centerTab}
                onValueChange={(v) => setCenterTab(v as WorkspaceCenterTab)}
              >
                <TabsList className="h-8">
                  <TabsTrigger value="canvas" className="text-xs px-3 h-6.5">
                    Layout Canvas
                  </TabsTrigger>
                  <TabsTrigger value="preview" className="text-xs px-3 h-6.5">
                    Server Preview
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {effectiveBlockers > 0 ? (
                <button
                  type="button"
                  onClick={() => setCenterTab("preview")}
                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                  {effectiveBlockers} release blocker{effectiveBlockers === 1 ? "" : "s"}
                </button>
              ) : (
                <Badge variant="success" className="text-[11px] gap-1">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  No layout blockers
                </Badge>
              )}

              {effectiveWarnings > 0 && (
                <Badge variant="warning" className="text-[11px]">
                  {effectiveWarnings} warning{effectiveWarnings === 1 ? "" : "s"}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5 xl:hidden">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMobileOutlineOpen(true)}
                className="h-7 text-xs gap-1"
              >
                <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Outline ({draft.sections.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMobileInspectorOpen(true)}
                className="h-7 text-xs gap-1"
              >
                <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
                Inspector
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Conflict Banner preserving unsaved form inputs for comparison */}
      {conflictBanner && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          <AlertTitle className="text-xs font-semibold">
            Draft Changed in Another Session (409 HOMEPAGE_DRAFT_CHANGED)
          </AlertTitle>
          <AlertDescription className="space-y-2 text-xs">
            <p>
              {conflictBanner}
              {conflictLatestDraft
                ? ` Server is now at Draft v${conflictLatestDraft.number} revision ${conflictLatestDraft.revision}.`
                : ""}
              {dirtyTargetKey
                ? " Your unsaved inspector fields have been kept untouched so you can review them before reloading."
                : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDirtyTargetKey(null);
                  void loadWorkspace({ preserveSelection: true });
                }}
              >
                Load Latest Server Draft (discard local unsaved form)
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {loadError && <ErrorBanner error={loadError} onRetry={() => void loadWorkspace()} />}

      {loading && !draft && !loadError ? (
        <HomepageLoadingShell />
      ) : !draft && !loadError ? (
        /* First-run / No Draft State */
        <Card className="border-border/80 bg-card shadow-xs max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
              No {platform === "APP" ? "Flutter App" : "Website"} Draft Active
              <PlatformBadge platform={platform} />
            </CardTitle>
            <CardDescription>
              {platformSummary?.live
                ? `Live Version ${platformSummary.live.number} is currently serving shoppers.`
                : "No live homepage has been published yet (Version 0)."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {platformSummary?.scheduled && (
              <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                <AlertTitle className="text-xs font-semibold">
                  Version {platformSummary.scheduled.number} is scheduled
                </AlertTitle>
                <AlertDescription className="text-xs space-y-2">
                  <p>
                    Scheduled to go live on{" "}
                    {formatIstDateTime(platformSummary.scheduled.publishAt)}. Creating a draft
                    coexists with this schedule; cancelling the schedule restores it as a draft.
                  </p>
                  {canPublish && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setCancelScheduleOpen(true)}
                    >
                      Cancel Schedule &amp; Edit Instead
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}

            <p className="text-xs text-muted-foreground leading-relaxed">
              Creating a draft copies the current live arrangement (or starts empty if nothing is
              published yet) and never affects the {platform === "APP" ? "Website" : "Flutter App"} homepage.
            </p>

            <div className="flex flex-wrap gap-2">
              {canManage ? (
                <Button
                  type="button"
                  onClick={() => setCreateDraftOpen(true)}
                  className="gap-1.5"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  Create Draft
                </Button>
              ) : (
                <Badge variant="secondary">Read-only access — you cannot create drafts</Badge>
              )}
              <Button type="button" variant="outline" asChild className="gap-1.5">
                <Link href={`/admin/homepages/${path}/versions`}>
                  <History className="h-4 w-4" aria-hidden="true" />
                  Browse Version History
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : draft ? (
        /* 3-Pane Studio Workspace (xl+), 1-2 col + Sheet drawers below xl */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Desktop Outline */}
          <aside className="hidden xl:flex xl:col-span-3 flex-col rounded-xl border border-border bg-card shadow-[var(--admin-card-shadow)] sticky top-[13.5rem] 2xl:top-48 max-h-[calc(100vh-14.5rem)] 2xl:max-h-[calc(100vh-13rem)] overflow-hidden">
            {outlinePanel}
          </aside>

          {/* Center Canvas / Server Preview */}
          <section aria-label="Draft layout workspace" className="xl:col-span-5 min-w-0">
            {centerTab === "canvas" ? (
              <HomepageCanvas
                draft={draft}
                sectionRules={sectionRules}
                selection={selection}
                dirtyTargetKey={dirtyTargetKey}
                canManage={canManage}
                mutationBusy={mutationBusy}
                couponOptionsById={couponOptionsById}
                sectionRefs={sectionRefs}
                onSelect={handleSelectWithGuard}
                onReorderItems={handleReorderItems}
                onDeleteItem={(sectionId, item, isGroupChild) =>
                  setDeleteItemTarget({ sectionId, item, isGroupChild })
                }
              />
            ) : (
              <ServerPreviewPane
                draft={draft}
                liveVersion={platformSummary?.live ?? null}
                tabs={tabs.filter((tab) => tab.isActive)}
                dirtyTargetKey={dirtyTargetKey}
                lastServerSyncAt={draft.updatedAt}
                onIssuesUpdated={setServerIssues}
                onSelectSectionByKey={(sectionKey) => {
                  const target = draft.sections.find((s) => s.key === sectionKey);
                  if (!target) return;
                  guardUnsavedThen(() => {
                    setCenterTab("canvas");
                    setSelection({ kind: "section", sectionId: target.id });
                  });
                }}
              />
            )}
          </section>

          {/* Desktop Right Inspector */}
          <aside className="hidden xl:block xl:col-span-4 rounded-xl border border-border bg-card shadow-[var(--admin-card-shadow)] sticky top-[13.5rem] 2xl:top-48 max-h-[calc(100vh-14.5rem)] 2xl:max-h-[calc(100vh-13rem)] overflow-y-auto">
            {inspectorPanel}
          </aside>
        </div>
      ) : null}

      {/* Responsive Drawers for < xl screens */}
      <Sheet open={mobileOutlineOpen} onOpenChange={setMobileOutlineOpen}>
        <SheetContent side="left" className="w-80 sm:max-w-sm p-0">
          <SheetHeader className="px-4 py-3 border-b border-border">
            <SheetTitle className="text-sm flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              Sections Outline
            </SheetTitle>
          </SheetHeader>
          <div className="h-[calc(100vh-4rem)]">{outlinePanel}</div>
        </SheetContent>
      </Sheet>

      <Sheet open={mobileInspectorOpen} onOpenChange={setMobileInspectorOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 overflow-y-auto">
          <SheetHeader className="px-4 py-3 border-b border-border">
            <SheetTitle className="text-sm flex items-center gap-1.5">
              <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
              Properties Inspector
            </SheetTitle>
          </SheetHeader>
          {inspectorPanel}
        </SheetContent>
      </Sheet>

      {/* Dialogs */}
      {draft && addSectionOpen && (
        <AddSectionDialog
          open={addSectionOpen}
          onOpenChange={setAddSectionOpen}
          platform={draft.platform}
          revision={draft.revision}
          sectionRules={sectionRules}
          existingKeys={draft.sections.map((s) => s.key)}
          existingCount={draft.sections.length}
          tabs={tabs}
          onCreate={handleAddSection}
        />
      )}

      {createDraftOpen && (
        <CreateDraftDialog
          open={createDraftOpen}
          onOpenChange={setCreateDraftOpen}
          platform={platform}
          liveVersion={platformSummary?.live ?? null}
          onCreated={(created) => {
            applyReturnedDraft(
              created,
              created.sections[0]
                ? { kind: "section", sectionId: created.sections[0].id }
                : null
            );
            loadWorkspace({ preserveSelection: true });
          }}
          onResumeExisting={() => void loadWorkspace()}
        />
      )}

      {draft && publishOpen && (
        <PublishDraftDialog
          open={publishOpen}
          onOpenChange={setPublishOpen}
          draft={draft}
          clientBlockerCount={effectiveBlockers}
          warningCount={effectiveWarnings}
          onPublished={() => {
            setPublishOpen(false);
            void loadWorkspace();
          }}
          onConflictDetected={() => void handleConflictError()}
        />
      )}

      {draft && scheduleOpen && (
        <ScheduleDraftDialog
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          draft={draft}
          existingSchedule={platformSummary?.scheduled ?? null}
          onScheduled={() => {
            setScheduleOpen(false);
            void loadWorkspace();
          }}
          onConflictDetected={() => void handleConflictError()}
        />
      )}

      {platformSummary?.scheduled && cancelScheduleOpen && (
        <CancelScheduleDialog
          open={cancelScheduleOpen}
          onOpenChange={setCancelScheduleOpen}
          platform={platform}
          scheduled={platformSummary.scheduled}
          hasDraft={Boolean(draft)}
          onCancelled={(restored) => {
            setCancelScheduleOpen(false);
            applyReturnedDraft(restored);
            loadWorkspace({ preserveSelection: true });
          }}
        />
      )}

      {/* Confirm Delete Section */}
      {draft && deleteSectionTarget && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDeleteSectionTarget(null)}
          title={`Remove section "${deleteSectionTarget.title || deleteSectionTarget.key}"?`}
          description={`${platform === "APP" ? "Flutter App" : "Website"} · Removes this section and any nested items from Draft v${draft.number}.`}
          submitLabel="Remove Section"
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const target = deleteSectionTarget;
            await enqueueDraftMutation(
              (rev) => homepagesAdminService.removeSection(path, target.id, rev),
              {
                successToast: "Section removed.",
                nextSelection: (returned) => {
                  if (selection?.sectionId === target.id) {
                    setDirtyTargetKey(null);
                    return returned.sections[0]
                      ? { kind: "section", sectionId: returned.sections[0].id }
                      : null;
                  }
                  return undefined;
                },
              }
            );
            setDeleteSectionTarget(null);
          }}
        />
      )}

      {/* Confirm Delete Item */}
      {draft && deleteItemTarget && (
        <FormDialog
          open
          onOpenChange={(v) => !v && setDeleteItemTarget(null)}
          title={`Remove "${deleteItemTarget.item.title || deleteItemTarget.item.banner?.name || deleteItemTarget.item.product?.title || "item"}"?`}
          description={
            !deleteItemTarget.isGroupChild &&
            "children" in deleteItemTarget.item &&
            deleteItemTarget.item.children.length > 0
              ? `Removes this group and its ${deleteItemTarget.item.children.length} child tile(s).`
              : "Removes this item from the section."
          }
          submitLabel="Remove Item"
          tone="danger"
          size="sm"
          onSubmit={async () => {
            const target = deleteItemTarget;
            await enqueueDraftMutation(
              (rev) =>
                homepagesAdminService.removeItem(path, target.sectionId, target.item.id, rev),
              {
                successToast: "Item removed.",
                nextSelection: () => {
                  if (
                    selection?.kind === "item" &&
                    selection.itemId === target.item.id
                  ) {
                    setDirtyTargetKey(null);
                    return { kind: "section", sectionId: target.sectionId };
                  }
                  return { kind: "section", sectionId: target.sectionId };
                },
              }
            );
            setDeleteItemTarget(null);
          }}
        />
      )}

      {/* Unsaved Edits Prompt */}
      <AlertDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved inspector edits?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes in the inspector. Save your changes first, or discard them
              to switch selection.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const act = pendingAction;
                setPendingAction(null);
                setDirtyTargetKey(null);
                act?.();
              }}
            >
              Discard Edits &amp; Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
