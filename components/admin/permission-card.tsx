"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface PermissionRequiredCardProps {
  permission: string;
  description: string;
}

/** Standardized access-denied card for admin routes missing required API permissions. */
export function PermissionRequiredCard({
  permission,
  description,
}: PermissionRequiredCardProps) {
  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto">
      <Card className="border-[var(--admin-danger-border,#F5BCBC)]">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-[var(--admin-danger-bg,#FEF2F2)] border border-[var(--admin-danger-border,#F5BCBC)] flex items-center justify-center">
            <ShieldAlert className="h-6 w-6 text-[var(--admin-danger-fg,#B91C1C)]" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Permission Required</h1>
          <p className="text-sm text-muted-foreground max-w-md leading-relaxed">
            You need{" "}
            <code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded border border-border text-foreground">
              {permission}
            </code>{" "}
            {description}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
