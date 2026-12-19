"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/* ─────────────────────────────────────────────────────────────────────────────
   Table  –  outer scroll wrapper + <table>
───────────────────────────────────────────────────────────────────────────── */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto rounded-xl"
    >
      <table
        data-slot="table"
        className={cn(
          "w-full caption-bottom text-sm border-separate border-spacing-0",
          className
        )}
        {...props}
      />
    </div>
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableHeader  –  <thead>
───────────────────────────────────────────────────────────────────────────── */
function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "bg-muted/65",
        "border-b border-border",
        "[&_tr]:border-b-0",
        className
      )}
      {...props}
    />
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableBody  –  <tbody>
───────────────────────────────────────────────────────────────────────────── */
function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn(
        "[&_tr:last-child>td]:border-b-0",
        className
      )}
      {...props}
    />
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableFooter  –  <tfoot>
───────────────────────────────────────────────────────────────────────────── */
function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-muted/50",
        "border-t border-border",
        "font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableRow  –  <tr>
───────────────────────────────────────────────────────────────────────────── */
function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-border/70",
        "hover:bg-muted/50",
        "data-[state=selected]:bg-primary/8",
        "transition-colors duration-150",
        className
      )}
      {...props}
    />
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableHead  –  <th>  (column header cell)
───────────────────────────────────────────────────────────────────────────── */
function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-3.5 text-left align-middle whitespace-nowrap",
        "text-[11px] font-semibold uppercase tracking-wider",
        "text-muted-foreground",
        "border-b border-border",
        "[&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        "first:pl-4 last:pr-4",
        className
      )}
      {...props}
    />
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableCell  –  <td>  (body cell)
───────────────────────────────────────────────────────────────────────────── */
function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-3.5 py-3.5 align-middle whitespace-nowrap",
        "text-[13px] text-foreground/90 tabular-nums",
        "border-b border-border/60",
        "[&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        "first:pl-4 last:pr-4",
        className
      )}
      {...props}
    />
  )
}

/* ─────────────────────────────────────────────────────────────────────────────
   TableCaption  –  <caption>
───────────────────────────────────────────────────────────────────────────── */
function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn(
        "mt-4 text-xs text-zinc-400 dark:text-zinc-500 font-medium",
        className
      )}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
