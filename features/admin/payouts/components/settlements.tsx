"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Plus, Wallet, SlidersHorizontal, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AdminPageHeader } from "@/components/admin/page-header";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { ErrorBanner } from "@/components/admin/error-banner";
import { RefreshButton } from "@/components/admin/list-kit";
import { PermissionRequiredCard } from "@/components/admin/permission-card";
import { SellerPicker } from "@/components/admin/pickers";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
import { clientValidationError, parseAdminApiError } from "@/lib/admin-api";
import { formatDateTime, formatMoney as money } from "@/lib/admin-format";
import { settlements, type DemoAccount, type DemoBoard, type DemoRule, type DemoEntry, type Operation } from "../settlements-api";

const emptyRule: DemoRule = { id: 0, name: "", sellerId: null, sellerName: null, active: false,
  commissionPercent: 0, fixedFee: 0, feeTaxPercent: 0, holdDays: 0 };
type Action = { account: DemoAccount; action: Operation; line?: DemoEntry };
type Request = Promise<{ data: DemoBoard; message: string }>;
type Commit = (request: Request) => Promise<void>;
const labels = { SALE: "Earning", RETURN: "Return", PAYOUT: "Demo payout", RELEASE: "Hold released" };

export function Settlements() {
  const { user } = useUser();
  const allowed = hasAdminPermission(user, ADMIN_PERMISSIONS.PAYOUT_RELEASE);
  const query = useAdminQuery(allowed ? "settlement-demo" : null, () => settlements.get().then((r) => r.data));
  const [rules, setRules] = React.useState(false);
  const [edit, setEdit] = React.useState<DemoRule | null>(null);
  const [archive, setArchive] = React.useState<DemoRule | null>(null);
  const [operation, setOperation] = React.useState<Action | null>(null);
  const [search, setSearch] = React.useState("");
  const board = query.data;
  const close = () => { setEdit(null); setOperation(null); setArchive(null); };

  const commit: Commit = async (request) => {
    try {
      const response = await request;
      query.setData(() => response.data);
      toast.success(response.message);
    } catch (error) {
      const parsed = parseAdminApiError(error);
      if (["DEMO_SETTLEMENT_CHANGED", "STATUS_CHANGED"].includes(parsed.code)) {
        close();
        toast.error(parsed.message);
        query.reload();
        return;
      }
      throw parsed;
    }
  };

  if (user && !allowed) return <PermissionRequiredCard permission="payout.release" description="to manage demo settlements." />;
  if (!board) return query.error ? <ErrorBanner error={query.error} onRetry={query.reload} /> : <p className="p-6">Loading settlements…</p>;
  if (!board.enabled) return <p className="p-6">Settlement simulation is available only in local development.</p>;
  const active = board.rules.find((r) => r.active && !r.sellerId);
  const total = (key: "pending" | "available" | "paid" | "reversed") =>
    money(board.accounts.reduce((n, a) => n + Math.round(a[key] * 100), 0) / 100);
  const term = search.trim().toLowerCase();
  const accounts = board.accounts.filter((a) => a.sellerName.toLowerCase().includes(term) ||
    a.entries.some((e) => e.orderNumber?.toLowerCase().includes(term)));
  const canPick = hasAdminPermission(user, ADMIN_PERMISSIONS.SELLER_KYC_READ);

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6">
      <Link href="/admin/payouts" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> Seller payouts
      </Link>
      <AdminPageHeader eyebrow="Finance · Local demo" title="Seller settlements"
        description="Manage earnings from demo deliveries. These balances are separate from bank payouts."
        actions={<>
          <RefreshButton loading={query.loading} onClick={query.reload} />
          <Button size="sm" onClick={() => { setRules(true); setEdit({ ...(active || emptyRule), id: 0, name: '', active: false }); }}>
            <Plus className="size-4" /> Create rule
          </Button>
        </>}
      />
      {query.error && <ErrorBanner error={query.error} onRetry={query.reload} />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([["pending", "Pending"], ["available", "Available"], ["paid", "Paid in demo"], ["reversed", "Reversed"]] as const).map(([key, title]) =>
          <Card key={key} className="gap-2 px-4 py-4">
            <span className="text-xs font-medium text-muted-foreground">{title}</span>
            <strong className="text-xl tabular-nums sm:text-2xl">{total(key)}</strong>
          </Card>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-muted p-1">
          <Button variant={rules ? "ghost" : "default"} size="sm" aria-pressed={!rules} onClick={() => setRules(false)}>
            <Wallet className="size-4" /> Sellers ({board.accounts.length})
          </Button>
          <Button variant={rules ? "default" : "ghost"} size="sm" aria-pressed={rules} onClick={() => setRules(true)}>
            <SlidersHorizontal className="size-4" /> Rules ({board.rules.length})
          </Button>
        </div>
        {!rules && <Input type="search" className="max-w-xs" value={search} placeholder="Search seller or order" aria-label="Search seller or order"
          onChange={(e) => setSearch(e.target.value)} />}
      </div>
      {rules ? (
        <>
          <p className="text-sm text-muted-foreground">
            The active default applies to future deliveries. An active seller rule overrides it. Otherwise, matching
            {" "}<Link className="text-primary underline" href="/admin/settings/commission">commission rules</Link> set the rate and fixed fee.
            {" "}<Link className="text-primary underline" href="/admin/settings/statutory">Configured TCS / TDS rates</Link> apply to the demo taxable value.
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {board.rules.map((rule) => (
              <Card key={rule.id} className="gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold wrap-anywhere">{rule.name}</h2>
                    <p className="text-xs text-muted-foreground">{rule.sellerName || "All sellers"}</p>
                  </div>
                  <span className={rule.active ? "rounded-full bg-emerald-100 px-2 py-1 text-xs text-emerald-800" : "rounded-full bg-muted px-2 py-1 text-xs"}>
                    {rule.active ? "Active" : "Inactive"}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {[["Commission", rule.commissionPercent+"%"], ["Fee per unit", money(rule.fixedFee)],
                    ["Tax on fees", rule.feeTaxPercent+"%"], ["Hold", rule.holdDays ? rule.holdDays+" days" : "Instant"]].map(([k,v]) =>
                    <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
                </dl>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEdit(rule)}>Edit</Button>
                  {!rule.active && <Button size="sm" onClick={() => setEdit({ ...rule, active: true })}>Activate</Button>}
                  {rule.active && rule.sellerId && <Button size="sm" variant="outline" onClick={() => setEdit({ ...rule, active: false })}>Use default</Button>}
                  {!rule.active && <Button size="sm" variant="ghost" onClick={() => setArchive(rule)}>Archive</Button>}
                </div>
              </Card>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Default for new deliveries · {active?.name} · {active?.commissionPercent}% commission · {active?.holdDays} days on hold. Customer COD and shipping fees are excluded.</p>
          {!accounts.length && <Card className="p-8 text-center text-sm text-muted-foreground">{term ? "No sellers match." : "Complete a package in the order delivery demo to see its earnings."}</Card>}
          {accounts.map((account) => <SellerAccount key={account.sellerId} account={account} open={setOperation} />)}
        </>
      )}
      {edit && <RuleDialog initial={edit} revision={board.revision} close={close} commit={commit} canPick={canPick} />}
      {archive && <FormDialog open title="Archive rule" description={archive.name} submitLabel="Archive" onOpenChange={close}
        notice="This removes the inactive rule from the list. Previous earnings stay unchanged."
        onSubmit={() => commit(settlements.archive(archive.id, board.revision))} />}
      {operation && <ActionDialog {...operation} close={close} commit={commit} />}
    </div>
  );
}

function SellerAccount({ account, open }: { account: DemoAccount; open: (value: Action) => void }) {
  return (
    <Card className="gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{account.sellerName}</h2>
          <p className="text-xs text-muted-foreground">{account.bankReady ? "Verified payout account" : "Payout account unavailable"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!account.entries.some(e => e.pending)}
            onClick={() => open({account, action:"RELEASE"})}>Release hold</Button>
          <Button size="sm" disabled={!account.bankReady || account.available <= 0}
            onClick={() => open({account, action:"PAYOUT"})}>Pay in demo</Button>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-4">
        {([["Pending", account.pending], ["Available", account.available], ["Paid", account.paid], ["Reversed", account.reversed]] as const)
          .map(([label, amount]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{money(amount)}</dd></div>)}
      </dl>
      {account.recovery > 0 && <p className="text-sm font-medium text-amber-700">{money(account.recovery)} will be recovered from future earnings.</p>}
      <div className="divide-y divide-border">
        {account.entries.map((e) =>
          <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 flex-1 basis-64 space-y-1">
              <p className="text-xs text-muted-foreground">{labels[e.kind]} · {formatDateTime(e.createdAt)} {e.orderNumber && "· " + e.orderNumber}</p>
              {e.title && <p className="text-sm font-medium">{e.title}{e.units > 0 && " × " + e.units}</p>}
              <p className="text-xs text-muted-foreground wrap-anywhere">{e.note}</p>
              {e.kind === "SALE" && <p className="text-xs leading-relaxed">
                Gross {money(e.gross)} · Commission {money(e.commission)} · Fixed fee {money(e.fee)} · Fee tax {money(e.feeTax)} · TCS {money(e.tcs)} · TDS {money(e.tds)}
              </p>}
              {e.pending && <p className="text-xs text-amber-700">Available {formatDateTime(e.eligibleAt)}</p>}
            </div>
            <div className="space-y-1 text-right">
              {e.kind !== "RELEASE" && <div className="text-sm font-semibold tabular-nums">
                {e.kind === "SALE" ? "+" : "−"}{money(e.amount)}
              </div>}
              {e.kind === "SALE" && e.remaining > 0 && (
                <Button size="sm" variant="outline" onClick={() => open({account, action:"RETURN", line:e})}>
                  <RotateCcw className="size-3.5" /> Demo return
                </Button>
              )}
              {e.kind === "SALE" && !e.remaining && <p className="text-xs text-muted-foreground">Reversed</p>}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

type DialogProps = { close: () => void; commit: Commit };
function ActionDialog({account, action, line, close, commit}: Action & DialogProps) {
  const [units,setUnits] = React.useState("1");
  const [reason,setReason] = React.useState("");
  const title = { RELEASE: "Release hold", PAYOUT: "Confirm demo payout", RETURN: "Simulate a return" }[action];
  const notice = {
    RELEASE: `Release all ${money(account.pending)} on hold early. Any recovery is deducted before payout.`,
    PAYOUT: `Record ${money(account.available)} as paid in the demo. No bank transfer will be made.`,
    RETURN: "Reverse the original net earning for the returned units. This only changes the demo ledger. Paid amounts are recovered from future earnings.",
  }[action];
  return (
    <FormDialog open onOpenChange={close} title={title} description={account.sellerName}
      submitLabel={title} notice={notice} tone={action === "RETURN" ? "warning" : "default"}
      onSubmit={async () => {
        if (line && (!Number.isInteger(+units) || +units < 1 || +units > line.remaining))
          throw clientValidationError({units: "Choose a valid quantity."});
        if (action === "RETURN" && reason.trim().length < 3)
          throw clientValidationError({reason: "Please provide a reason."});
        await commit(settlements.change(account, action, {
          itemId: line?.itemId || undefined, units: line ? +units : undefined, reason: reason.trim() || undefined,
        }));
      }}>
      {line && <>
        <p className="text-sm font-medium">{line.title} · {line.orderNumber}</p>
        <FormField label={`Units to reverse (up to ${line.remaining})`} name="units" required>
          <Input type="number" value={units} min={1} max={line.remaining} onChange={e => setUnits(e.target.value)} />
        </FormField>
        <FormField label="Return reason" name="reason" required>
          <Input value={reason} maxLength={240} onChange={e => setReason(e.target.value)} />
        </FormField>
      </>}
    </FormDialog>
  );
}

function RuleDialog({initial,revision,close,commit,canPick}: DialogProps & {initial:DemoRule;revision:string;canPick:boolean}) {
  const [name, setName] = React.useState(initial.name);
  const [active, setActive] = React.useState(initial.active);
  const [seller, setSeller] = React.useState<{id:string;label:string} | null>(
    initial.sellerId ? {id:initial.sellerId, label:initial.sellerName || initial.sellerId} : null
  );
  const [values, setValues] = React.useState({
    commissionPercent: String(initial.commissionPercent), fixedFee: String(initial.fixedFee),
    feeTaxPercent: String(initial.feeTaxPercent), holdDays: String(initial.holdDays),
  });
  const fields = [
    ["commissionPercent","Commission (%)",100],["fixedFee","Fixed fee per unit (₹)",99999999],
    ["feeTaxPercent","Tax on fees (%)",100],["holdDays","Hold days",365],
  ] as const;
  return (
    <FormDialog open onOpenChange={close} title={initial.id ? "Manage rule" : "Create rule"}
      description="Rates are saved only for the settlement demo. Existing earnings keep their original amounts."
      notice={active ? "Activating this rule replaces the active rule for the same scope. A seller override takes priority over the default." : undefined}
      submitLabel={active ? "Save and activate" : "Save inactive rule"}
      onSubmit={async () => {
        if (!name.trim()) throw clientValidationError({name:"Enter a name."});
        for (const [key, label, max] of fields) {
          const input = values[key].trim();
          if (!input || !Number.isFinite(+input) || +input < 0 || +input > max || (key === "holdDays" && !Number.isInteger(+input)))
            throw clientValidationError({[key]:`${label} must be between 0 and ${max}.`});
        }
        await commit(settlements.save({
          ...initial, name:name.trim(), active, sellerId:seller?.id || null,
          commissionPercent:+values.commissionPercent, fixedFee:+values.fixedFee, feeTaxPercent:+values.feeTaxPercent, holdDays:+values.holdDays,
        }, revision));
      }}>
      <FormField name="name" label="Rule name" required><Input value={name} maxLength={90} onChange={e=>setName(e.target.value)} /></FormField>
      {initial.id ? <div className="text-sm">Applies to {initial.sellerName || "all sellers"}</div> : (
        <FormField name="sellerId" label="Seller (leave empty for all sellers)">
          {canPick ? <SellerPicker value={seller} onChange={setSeller} placeholder="All sellers" /> :
            <Input placeholder="Optional seller ID" value={seller?.id ?? ""} onChange={e=>setSeller(e.target.value?{id:e.target.value.trim(),label:""}:null)} />}
        </FormField>
      )}
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([key,label,max])=>(
          <FormField name={key} key={key} label={label} required>
            <Input type="number" min={0} step={key==="holdDays"?1:0.01} max={max} value={values[key]}
              onChange={e=>setValues({...values,[key]:e.target.value})} />
          </FormField>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)} />
        Activate for future deliveries
      </label>
      <p className="text-xs text-muted-foreground">Set hold days to zero for instant availability. To replace the active default, activate another global rule.</p>
    </FormDialog>
  );
}
