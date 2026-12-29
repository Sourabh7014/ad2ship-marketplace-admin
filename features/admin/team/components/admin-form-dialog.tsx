"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { StatusBadge } from "@/components/admin/status-badge";
import { clientValidationError } from "@/lib/admin-api";
import { teamAdminService } from "@/features/admin/team/api.service";
import {
  canSignIn,
  hasUsableMobile,
  sameMobile,
  validateAdminEdit,
  validateNewAdmin,
  type AdminFormProblem,
} from "@/features/admin/team/team-rules";
import type { AdminAccount, AdminAccountDetail, AdminRole } from "@/types/admin";

/** Load the roles once for role pickers. */
export function useRoles() {
  const [roles, setRoles] = React.useState<AdminRole[] | null>(null);
  React.useEffect(() => {
    let active = true;
    teamAdminService
      .listRoles()
      .then((res) => {
        if (active) setRoles(res.data.roles ?? []);
      })
      .catch(() => {
        if (active) setRoles([]);
      });
    return () => {
      active = false;
    };
  }, []);
  return roles;
}

const PROBLEM_TEXT: Record<AdminFormProblem, string> = {
  name_required: "Name is required.",
  email_invalid: "Enter a valid email address.",
  role_required: "Choose a role.",
  mobile_required: "Enter the admin's own mobile number: sign-in codes are sent to it by SMS.",
  mobile_invalid: "Enter a valid 10-digit Indian mobile number.",
  mobile_required_for_login:
    "This admin can sign in, so they need a mobile number: sign-in codes go only by SMS. Switch the account off first to remove it.",
};

const toFieldErrors = (errors: Partial<Record<string, AdminFormProblem>>) =>
  Object.fromEntries(
    Object.entries(errors).flatMap(([field, problem]) => (problem ? [[field, PROBLEM_TEXT[problem]]] : []))
  );

/**
 * Add a new admin, or edit `admin` (admin.manage). Every admin signs in with a one-time code sent
 * by SMS to their mobile, so a mobile is required; email is a contact field only.
 */
export function AdminFormDialog({
  admin,
  isSelf = false,
  onClose,
  onSaved,
}: {
  admin?: AdminAccount | null;
  /** Admins cannot change their own role. */
  isSelf?: boolean;
  onClose: () => void;
  onSaved: (detail: AdminAccountDetail) => void;
}) {
  const editing = Boolean(admin);
  const roles = useRoles();
  const [name, setName] = React.useState(admin?.name ?? "");
  const [email, setEmail] = React.useState(admin?.email ?? "");
  const [mobile, setMobile] = React.useState(admin?.mobile ?? "");
  const [roleId, setRoleId] = React.useState(admin?.role?.id ?? "");

  const legacyNoMobile = Boolean(admin && !hasUsableMobile(admin.mobile));
  const loginEnabled = admin ? canSignIn(admin.status) : true;
  const mobileEdited = Boolean(admin) && mobile.trim() !== "" && !sameMobile(mobile, admin?.mobile);

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${admin?.name}` : "Add admin"}
      submitLabel={editing ? "Save changes" : "Add admin"}
      notice={
        editing
          ? "Sign-in codes go only by SMS to the mobile number below; email is a contact address and never receives a code. A changed number stays unverified until this admin signs in with an SMS code."
          : "The new admin signs in with a one-time code sent by SMS to this mobile number, so enter their own number. Email is a contact address only. You can only give a role whose permissions you have yourself."
      }
      onSubmit={async () => {
        const values = { name, email, mobile, roleId };
        if (!editing) {
          const checked = validateNewAdmin(values);
          if (!checked.ok) throw clientValidationError(toFieldErrors(checked.errors));
          const res = await teamAdminService.createAdmin(checked.body);
          toast.success(res.message || "Admin added.");
          onSaved(res.data);
          return;
        }

        const checked = validateAdminEdit(values, admin!, { isSelf });
        if (!checked.ok) throw clientValidationError(toFieldErrors(checked.errors));
        if (Object.keys(checked.body).length === 0) {
          toast.info("Nothing changed.");
          return;
        }
        const res = await teamAdminService.updateAdmin(admin!.id, checked.body);
        toast.success(
          res.message ||
            (checked.mobileChanged
              ? "Admin updated. The new mobile number is unverified until they sign in with it."
              : "Admin updated.")
        );
        onSaved(res.data);
      }}
    >
      {legacyNoMobile && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[var(--admin-warning-border,#EDD095)] bg-[var(--admin-warning-bg,#FEF6E6)] p-3 text-xs text-[var(--admin-warning-fg,#8A5300)] leading-relaxed"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-px" aria-hidden="true" />
          <span>
            This admin has no mobile number, so they cannot sign in: sign-in codes go only by SMS.
            Add the number they have confirmed is theirs. Do not use someone else&apos;s number.
          </span>
        </div>
      )}
      <FormField label="Name" name="name" required>
        <Input id="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Email (contact)" name="email" required hint="Contact address. It never receives sign-in codes.">
          <Input id="email" type="email" value={email} maxLength={160} onChange={(e) => setEmail(e.target.value)} />
        </FormField>
        <FormField
          label={
            <span className="inline-flex items-center gap-2">
              <span>Mobile (SMS sign-in)</span>
              {admin && hasUsableMobile(admin.mobile) && !mobileEdited && (
                <StatusBadge
                  label={admin.isMobileVerified ? "Verified" : "Not verified yet"}
                  tone={admin.isMobileVerified ? "success" : "neutral"}
                />
              )}
              {mobileEdited && <StatusBadge label="Unverified after save" tone="warning" />}
            </span>
          }
          name="mobile"
          required={loginEnabled}
          hint={
            editing
              ? loginEnabled
                ? "Required while this admin can sign in. Any Indian format."
                : "This account is switched off; you may clear the number."
              : "Required. Any Indian format, e.g. +91 98765 43210."
          }
        >
          <Input
            id="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={mobile}
            maxLength={20}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="+91 98765 43210"
          />
        </FormField>
      </div>
      <FormField
        label="Role"
        name="roleId"
        required
        hint={isSelf ? "You cannot change your own role." : undefined}
      >
        <Select value={roleId} onValueChange={setRoleId} disabled={!roles || isSelf}>
          <SelectTrigger id="roleId" className="w-full">
            <SelectValue placeholder={roles ? "Choose a role" : "Loading roles…"} />
          </SelectTrigger>
          <SelectContent>
            {(roles ?? []).map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.name} · {r.permissions.length} permissions
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
    </FormDialog>
  );
}
