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
      <Card className="border-rose-200 dark:border-rose-900/60">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-foreground">Permission Required</h1>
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
