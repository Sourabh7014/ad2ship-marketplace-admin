"use client";

import * as React from "react";
import { Mail, RefreshCw, Shield, User as UserIcon } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUser } from "@/context/UserContext";
import { isSuperAdmin } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

function getInitials(name?: string | null) {
  const parts = (name || "Admin").trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "AD"
  );
}

export default function AdminProfilePage() {
  const { user, refreshUserStatus } = useUser();
  const [refreshing, setRefreshing] = React.useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshUserStatus();
    } finally {
      setRefreshing(false);
    }
  };

  const roles: string[] = Array.isArray(user?.roles)
    ? user.roles
    : user?.role
      ? [user.role]
      : [];
  const permissions: string[] = Array.isArray(user?.permissions)
    ? user.permissions
    : [];
  const superAdmin = isSuperAdmin(user);

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-5">
      <AdminPageHeader
        eyebrow="Account"
        title="Admin Profile"
        description="Active administrator identity, roles, and API permissions."
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleRefresh}
            disabled={refreshing}
            className="gap-2 rounded-lg"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                refreshing && "animate-spin motion-reduce:animate-none"
              )}
              aria-hidden="true"
            />
            Sync Profile
          </Button>
        }
      />

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardContent className="px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar className="size-12 rounded-xl border border-primary/20 bg-primary/10">
              <AvatarFallback className="rounded-xl bg-primary text-primary-foreground text-sm font-bold">
                {getInitials(user?.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-base font-bold text-foreground truncate">
                {user?.name || "Administrator"}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {user?.email || "—"}
              </p>
            </div>
          </div>
          {user?.role && (
            <span className="self-start sm:self-auto rounded-full bg-primary/10 text-primary border border-primary/20 px-3 py-1 text-xs font-semibold">
              {user.role}
            </span>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardHeader className="px-5">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-primary" aria-hidden="true" />
            Account Details
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 grid gap-4 sm:grid-cols-2 text-sm">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Name</p>
            <p className="font-semibold text-foreground wrap-anywhere">
              {user?.name || "—"}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Email</p>
            <p className="font-semibold text-foreground flex items-center gap-1.5 min-w-0">
              <Mail
                className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{user?.email || "—"}</span>
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Admin ID</p>
            <p className="font-mono text-xs text-foreground break-all">
              {user?.id || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Primary Role</p>
            <p className="font-semibold text-foreground">{user?.role || "—"}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/80 bg-card py-5 shadow-xs">
        <CardHeader className="px-5">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
            Roles &amp; Permissions
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Assigned Roles
            </p>
            <div className="flex flex-wrap gap-2">
              {roles.length === 0 ? (
                <span className="text-xs text-muted-foreground">
                  No roles reported
                </span>
              ) : (
                roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-primary/10 text-primary border border-primary/20 px-3 py-1 text-xs font-semibold"
                  >
                    {r}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Granted Permissions
            </p>
            {superAdmin ? (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                SUPER_ADMIN access — all Seller KYC, Warehouse Same-Day, and Catalog permissions granted.
              </p>
            ) : permissions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No explicit permissions listed.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {permissions.map((perm) => (
                  <code
                    key={perm}
                    className="rounded-lg border border-border bg-muted/50 px-2.5 py-1 text-xs font-mono text-foreground"
                  >
                    {perm}
                  </code>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
