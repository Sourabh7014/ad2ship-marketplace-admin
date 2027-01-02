"use client";
import { useState, type FormEvent } from "react";
import { adminRequest } from "@/lib/admin-api";
import { useAdminQuery } from "@/hooks/use-admin-query";
import { useUser } from "@/context/UserContext";
import { ADMIN_PERMISSIONS, hasAdminPermission } from "@/lib/admin-permissions";
type Ticket = {
  id: string;
  number: string;
  status: string;
  subject: string;
  order: { orderNumber: string } | null;
  hasEarlier: boolean;
  replies: { message: string; fromSupport: boolean; createdAt: string }[];
};
type TicketPage = { items: Ticket[]; hasNext: boolean };

const field = "mt-1 w-full rounded-lg border bg-white p-2 text-sm";
const button =
  "rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
export default function SupportPage() {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const { user } = useUser();
  const allowed = hasAdminPermission(user, ADMIN_PERMISSIONS.CUSTOMER_MANAGE);
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useAdminQuery<TicketPage>(
    allowed ? "support-" + page + "-" + status : null,
    async () =>
      (
        await adminRequest<TicketPage>({
          url: "/support",
          method: "GET",
          params: { page, status: status || undefined },
        })
      ).data,
  );
  if (!allowed)
    return <p className="p-6">Customer management access required.</p>;
  async function submit(e: FormEvent<HTMLFormElement>, id?: string) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fields = new FormData(form);
    const message = String(fields.get("message") ?? "").trim();
    if (!message || (!id && !String(fields.get("subject") ?? "").trim())) {
      setNotice("Please complete the required fields.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      await adminRequest({
        method: "POST",
        url: "/support/" + id + "/reply",
        data: { message, resolve: fields.has("resolve") },
      });
      form.reset();
      setNotice(id ? "Reply sent." : "Ticket created.");
      if (page === 1) void reload();
      else setPage(1);
    } catch {
      setNotice("Could not send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 p-4 text-sm text-zinc-800">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Support tickets</h1>
        <button
          type="button"
          onClick={() => void reload()}
          className="underline"
        >
          Refresh
        </button>
      </header>
      <select
        aria-label="Ticket status"
        className="rounded-lg border px-3 py-2"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          setPage(1);
        }}
      >
        <option value="">All tickets</option>
        <option value="OPEN">Open</option>
        <option value="ANSWERED">Answered</option>
        <option value="RESOLVED">Resolved</option>
      </select>
      <p role="status">{notice}</p>
      {error ? (
        <p role="alert">Could not load tickets. Please refresh.</p>
      ) : loading ? (
        <p>Loading tickets…</p>
      ) : !data?.items.length ? (
        <p>No tickets here yet.</p>
      ) : (
        data.items.map((ticket) => (
          <article
            key={ticket.id}
            className="space-y-3 rounded-xl border bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="break-words font-semibold">{ticket.subject}</h2>
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs">
                {ticket.status}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              {ticket.number} {ticket.order && " · " + ticket.order.orderNumber}
            </p>
            {ticket.hasEarlier && <p>Showing the latest 20 messages.</p>}
            {ticket.replies.map((reply, i) => (
              <div
                key={i}
                className={
                  reply.fromSupport
                    ? "rounded-lg bg-blue-50 p-3"
                    : "rounded-lg bg-zinc-50 p-3"
                }
              >
                <p className="text-xs font-medium">
                  {reply.fromSupport ? "Support" : "Customer"} ·{" "}
                  {new Date(reply.createdAt).toLocaleString("en-IN")}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">
                  {reply.message}
                </p>
              </div>
            ))}
            <form onSubmit={(e) => submit(e, ticket.id)} className="space-y-2">
              <textarea
                aria-label={"Reply to " + ticket.number}
                className={field}
                required
                maxLength={2000}
                name="message"
                placeholder="Write a reply"
              />
              <label className="mr-4">
                <input type="checkbox" name="resolve" /> Resolve with reply
              </label>
              <button disabled={busy} className={button}>
                {ticket.status === "RESOLVED" ? "Reopen and reply" : "Reply"}
              </button>
            </form>
          </article>
        ))
      )}
      <div className="flex items-center justify-end gap-3">
        <button
          disabled={page === 1 || loading}
          onClick={() => setPage(page - 1)}
          className="disabled:opacity-40"
        >
          Previous
        </button>
        <span>Page {page}</span>
        <button
          disabled={!data?.hasNext || loading}
          onClick={() => setPage(page + 1)}
          className="disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </section>
  );
}
