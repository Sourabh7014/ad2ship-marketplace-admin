"use client";

import * as React from "react";
import { Check, Loader2, Plus, Search } from "lucide-react";
import { SwitchField } from "@/components/admin/form-dialog";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { DeliveryType } from "@/types/admin";
import type {
  CreateHomeSectionInput,
  HomeDraftTab,
  HomeOption,
  HomePlatform,
  HomeSectionTypeRule,
} from "@/types/homepages";
import { fromIstDateTimeLocalInput } from "../homepage-dates";
import {
  allowsSectionCampaign,
  CONTENT_SOURCE_META,
  getRulesForPlatform,
  getSectionUiMeta,
  MAX_HOME_SECTIONS,
  VALID_FILL_SOURCES,
  validateSectionClient,
  type SectionDraftFormInput,
} from "../homepage-rules";
import { buildCreateSectionPayload } from "../homepage-serializers";
import { HomepageOptionPicker, InspectorField, PlatformBadge } from "./homepage-shared";
import { SectionThumbnail, SectionTypeIcon } from "./section-thumbnails";

const NO_FILTER_VALUE = "__all__";

export function AddSectionDialog({
  open,
  onOpenChange,
  platform,
  revision,
  sectionRules,
  existingKeys,
  existingCount,
  tabs,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: HomePlatform;
  revision: number;
  sectionRules: HomeSectionTypeRule[];
  existingKeys: string[];
  existingCount: number;
  tabs: HomeDraftTab[];
  onCreate: (payload: CreateHomeSectionInput) => Promise<void>;
}) {
  const platformRules = React.useMemo(
    () => getRulesForPlatform(sectionRules, platform),
    [sectionRules, platform]
  );

  const [search, setSearch] = React.useState("");
  const [selectedRule, setSelectedRule] = React.useState<HomeSectionTypeRule | null>(
    () => platformRules[0] ?? null
  );

  const [form, setForm] = React.useState<SectionDraftFormInput>(() => ({
    type: platformRules[0]?.type ?? "",
    key: "",
    source: platformRules[0]?.sources[0] ?? "MANUAL",
    fillSource: platformRules[0]?.sources[0] === "HYBRID" ? "NEW_ARRIVALS" : null,
    title: "",
    subtitle: "",
    tabId: null,
    deliveryType: null,
    collectionId: null,
    campaignId: null,
    itemLimit: platformRules[0]?.maxItemLimit ? "10" : "",
    isVisible: true,
    startsAt: null,
    endsAt: null,
  }));

  const [startsLocal, setStartsLocal] = React.useState("");
  const [endsLocal, setEndsLocal] = React.useState("");
  const [collectionOption, setCollectionOption] = React.useState<HomeOption | null>(null);
  const [campaignOption, setCampaignOption] = React.useState<HomeOption | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  const selectRule = (rule: HomeSectionTypeRule) => {
    setSelectedRule(rule);
    const firstSource = rule.sources[0] ?? "MANUAL";
    setForm((prev) => ({
      ...prev,
      type: rule.type,
      source: firstSource,
      fillSource: firstSource === "HYBRID" ? "NEW_ARRIVALS" : null,
      collectionId: null,
      campaignId: null,
      itemLimit: rule.maxItemLimit ? String(Math.min(10, rule.maxItemLimit)) : "",
    }));
    setCollectionOption(null);
    setCampaignOption(null);
    setErrors({});
  };

  const filteredRules = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return platformRules;
    return platformRules.filter((r) => {
      const meta = getSectionUiMeta(r.type);
      const hay = `${r.type} ${meta?.label ?? ""} ${meta?.purpose ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [platformRules, search]);

  const atLimit = existingCount >= MAX_HOME_SECTIONS;
  const needsCollection = form.source === "COLLECTION" || form.fillSource === "COLLECTION";
  const allowCampaign = allowsSectionCampaign(form.type, form.source, selectedRule);
  const selectedMeta = selectedRule ? getSectionUiMeta(selectedRule.type) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || atLimit || !selectedRule) return;

    const validationErrors = validateSectionClient(platform, form, selectedRule, {
      isCreate: true,
      existingKeys,
    });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const payload = buildCreateSectionPayload(platform, revision, form, selectedRule);
    setSubmitting(true);
    try {
      await onCreate(payload);
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !submitting && onOpenChange(v)}>
      <DialogContent className="sm:max-w-5xl max-h-[92vh] overflow-y-auto p-0 gap-0">
        <DialogHeader className="px-6 py-4 border-b border-border/80">
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Add Homepage Section
            <PlatformBadge platform={platform} />
            <Badge variant={atLimit ? "destructive" : "secondary"} className="text-[11px]">
              {existingCount}/{MAX_HOME_SECTIONS} sections
            </Badge>
          </DialogTitle>
          <DialogDescription>
            Pick a section layout supported on {platform === "APP" ? "Flutter App" : "Website"} and
            configure its initial settings.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="grid lg:grid-cols-12">
            {/* Left: Platform Section Catalog */}
            <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-border/80 p-5 space-y-3">
              <div className="relative">
                <Search
                  className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search section types (e.g. hero, budget, coupon)..."
                  className="pl-9"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
                {filteredRules.map((rule) => {
                  const meta = getSectionUiMeta(rule.type);
                  const isSelected = selectedRule?.type === rule.type;
                  return (
                    <button
                      key={rule.type}
                      type="button"
                      onClick={() => selectRule(rule)}
                      className={cn(
                        "text-left rounded-xl border p-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                          : "border-border/80 hover:border-border bg-card"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <SectionTypeIcon type={rule.type} className="h-4 w-4 text-primary shrink-0" />
                          <span className="text-xs font-semibold truncate">
                            {meta?.label ?? rule.type}
                          </span>
                        </div>
                        {isSelected && (
                          <Check className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <SectionThumbnail kind={meta?.thumbnailKind ?? "grid"} />
                      <p className="mt-2 text-[11px] text-muted-foreground line-clamp-2 leading-snug">
                        {meta?.purpose ?? rule.type}
                      </p>
                      <p className="mt-1.5 text-[10px] font-medium text-foreground/80">
                        {meta?.capacitySummary ?? `${rule.items.min}–${rule.items.max} items`}
                      </p>
                    </button>
                  );
                })}
                {filteredRules.length === 0 && (
                  <p className="col-span-full py-8 text-center text-xs text-muted-foreground">
                    No section types match &ldquo;{search}&rdquo;.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Initial Configuration */}
            <div className="lg:col-span-5 p-5 space-y-4">
              {selectedRule && (
                <>
                  <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-1">
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <SectionTypeIcon type={selectedRule.type} className="h-3.5 w-3.5 text-primary" />
                      {selectedMeta?.label ?? selectedRule.type}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {selectedMeta?.capacitySummary}
                    </p>
                  </div>

                  {atLimit && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                      This homepage already has {MAX_HOME_SECTIONS} sections (the maximum allowed).
                      Remove a section before adding a new one.
                    </div>
                  )}

                  <InspectorField label="Section Title" name="add-sec-title" error={errors.title}>
                    <Input
                      id="add-sec-title"
                      value={form.title}
                      maxLength={120}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      placeholder="Optional shopper heading (max 120 chars)"
                    />
                  </InspectorField>

                  <InspectorField label="Subtitle" name="add-sec-subtitle" error={errors.subtitle}>
                    <Input
                      id="add-sec-subtitle"
                      value={form.subtitle}
                      maxLength={200}
                      onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                      placeholder="Optional supporting line"
                    />
                  </InspectorField>

                  <InspectorField
                    label="Section Key (optional slug)"
                    name="add-sec-key"
                    error={errors.key}
                    hint="Leave blank to auto-generate. Banner & tile links ('HOME_SECTION') can reference this key."
                  >
                    <Input
                      id="add-sec-key"
                      value={form.key ?? ""}
                      maxLength={60}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          key: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                        }))
                      }
                      placeholder="e.g. summer-trending"
                      className="font-mono text-xs"
                    />
                  </InspectorField>

                  {selectedRule.sources.length > 1 && (
                    <InspectorField label="Content Source" name="add-sec-source" error={errors.source}>
                      <Select
                        value={form.source}
                        onValueChange={(nextSource) => {
                          setForm((f) => ({
                            ...f,
                            source: nextSource,
                            fillSource: nextSource === "HYBRID" ? "NEW_ARRIVALS" : null,
                            collectionId: null,
                            campaignId: null,
                          }));
                          setCollectionOption(null);
                          setCampaignOption(null);
                        }}
                      >
                        <SelectTrigger id="add-sec-source">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedRule.sources.map((src) => {
                            const info =
                              CONTENT_SOURCE_META[src as keyof typeof CONTENT_SOURCE_META];
                            return (
                              <SelectItem key={src} value={src}>
                                {info?.label ?? src}
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </InspectorField>
                  )}

                  {form.source === "HYBRID" && (
                    <InspectorField
                      label="Fill Remaining Slots From"
                      name="add-sec-fill"
                      required
                      error={errors.fillSource}
                    >
                      <Select
                        value={form.fillSource ?? "NEW_ARRIVALS"}
                        onValueChange={(v) =>
                          setForm((f) => ({
                            ...f,
                            fillSource: v,
                            collectionId: v === "COLLECTION" ? f.collectionId : null,
                          }))
                        }
                      >
                        <SelectTrigger id="add-sec-fill">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {VALID_FILL_SOURCES.map((fs) => (
                            <SelectItem key={fs.value} value={fs.value}>
                              {fs.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </InspectorField>
                  )}

                  {needsCollection && (
                    <InspectorField
                      label="Collection"
                      name="add-sec-collection"
                      required
                      error={errors.collectionId}
                    >
                      <HomepageOptionPicker
                        optionType="collection"
                        value={collectionOption}
                        onChange={(opt) => {
                          setCollectionOption(opt);
                          setForm((f) => ({ ...f, collectionId: opt?.id ?? null }));
                        }}
                        placeholder="Choose collection..."
                      />
                    </InspectorField>
                  )}

                  {allowCampaign && (
                    <InspectorField
                      label="Homepage Campaign"
                      name="add-sec-campaign"
                      error={errors.campaignId}
                      hint={
                        form.source === "CAMPAIGN"
                          ? "Leave empty to let the backend automatically pick the highest-priority active campaign."
                          : "Optional campaign badge/filter attached to this deal grid."
                      }
                    >
                      <HomepageOptionPicker
                        optionType="campaign"
                        value={campaignOption}
                        onChange={(opt) => {
                          setCampaignOption(opt);
                          setForm((f) => ({ ...f, campaignId: opt?.id ?? null }));
                        }}
                        placeholder="Auto-pick active campaign by priority"
                      />
                    </InspectorField>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    {selectedRule.maxItemLimit !== null && (
                      <InspectorField
                        label={`Display Limit (1–${selectedRule.maxItemLimit})`}
                        name="add-sec-limit"
                        error={errors.itemLimit}
                      >
                        <Input
                          id="add-sec-limit"
                          type="number"
                          min={1}
                          max={selectedRule.maxItemLimit}
                          value={form.itemLimit}
                          onChange={(e) => setForm((f) => ({ ...f, itemLimit: e.target.value }))}
                        />
                      </InspectorField>
                    )}

                    <InspectorField label="Delivery Mode" name="add-sec-delivery">
                      <Select
                        value={form.deliveryType ?? NO_FILTER_VALUE}
                        onValueChange={(v) =>
                          setForm((f) => ({
                            ...f,
                            deliveryType: v === NO_FILTER_VALUE ? null : (v as DeliveryType),
                          }))
                        }
                      >
                        <SelectTrigger id="add-sec-delivery">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_FILTER_VALUE}>All Delivery Modes</SelectItem>
                          <SelectItem value="STANDARD">Standard Only</SelectItem>
                          <SelectItem value="SAME_DAY">Same-day / Quick Drop Only</SelectItem>
                        </SelectContent>
                      </Select>
                    </InspectorField>

                    {platform === "APP" && (
                      <InspectorField label="App Tab Filter" name="add-sec-tab" className="sm:col-span-2">
                        <Select
                          value={form.tabId ?? NO_FILTER_VALUE}
                          onValueChange={(v) =>
                            setForm((f) => ({
                              ...f,
                              tabId: v === NO_FILTER_VALUE ? null : v,
                            }))
                          }
                        >
                          <SelectTrigger id="add-sec-tab">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NO_FILTER_VALUE}>All Tabs</SelectItem>
                            {tabs.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.label} ({t.key})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </InspectorField>
                    )}

                    <InspectorField label="Starts (IST)" name="add-sec-starts">
                      <Input
                        id="add-sec-starts"
                        type="datetime-local"
                        value={startsLocal}
                        onChange={(e) => {
                          setStartsLocal(e.target.value);
                          setForm((f) => ({
                            ...f,
                            startsAt: fromIstDateTimeLocalInput(e.target.value),
                          }));
                        }}
                      />
                    </InspectorField>

                    <InspectorField label="Ends (IST)" name="add-sec-ends" error={errors.endsAt}>
                      <Input
                        id="add-sec-ends"
                        type="datetime-local"
                        value={endsLocal}
                        onChange={(e) => {
                          setEndsLocal(e.target.value);
                          setForm((f) => ({
                            ...f,
                            endsAt: fromIstDateTimeLocalInput(e.target.value),
                          }));
                        }}
                      />
                    </InspectorField>
                  </div>

                  <SwitchField
                    label="Visible on homepage"
                    description="Hidden sections are saved in draft but excluded from publish checks."
                    checked={form.isVisible}
                    onCheckedChange={(checked) => setForm((f) => ({ ...f, isVisible: checked }))}
                  />
                </>
              )}
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t border-border/80 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || atLimit || !selectedRule}
              className="gap-1.5"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              Add Section
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
