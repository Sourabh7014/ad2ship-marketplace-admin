"use client";

import * as React from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { clientValidationError } from "@/lib/admin-api";
import { teamAdminService, type AdminInput } from "@/features/admin/team/api.service";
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invite a new admin, or edit `admin`. New admins log in with an OTP to their email or mobile. */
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

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={editing ? `Edit ${admin?.name}` : "Add admin"}
      submitLabel={editing ? "Save changes" : "Add admin"}
      notice={
        editing
          ? "A changed email or mobile must be verified again at the next login."
          : "The new admin logs in with an OTP sent to this email or mobile. You can only give a role whose permissions you have yourself."
      }
      onSubmit={async () => {
        const errors: Record<string, string> = {};
        if (!name.trim()) errors.name = "Name is required.";
        if (!EMAIL_RE.test(email.trim())) errors.email = "Enter a valid email address.";
        if (!roleId) errors.roleId = "Choose a role.";
        if (Object.keys(errors).length) throw clientValidationError(errors);

        if (!editing) {
          const res = await teamAdminService.createAdmin({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            roleId,
            mobile: mobile.trim() || undefined,
          });
          toast.success(res.message || "Admin added.");
          onSaved(res.data);
          return;
        }

        const body: AdminInput = {};
        if (name.trim() !== admin!.name) body.name = name.trim();
        if (email.trim().toLowerCase() !== admin!.email.toLowerCase()) body.email = email.trim().toLowerCase();
        const nextMobile = mobile.trim();
        if (nextMobile !== (admin!.mobile ?? "")) body.mobile = nextMobile || null;
        if (roleId !== admin!.role?.id) body.roleId = roleId;
        if (Object.keys(body).length === 0) {
          toast.info("Nothing changed.");
          return;
        }
        const res = await teamAdminService.updateAdmin(admin!.id, body);
        toast.success(res.message || "Admin updated.");
        onSaved(res.data);
      }}
    >
      <FormField label="Name" name="name" required>
        <Input id="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Email" name="email" required>
          <Input id="email" type="email" value={email} maxLength={160} onChange={(e) => setEmail(e.target.value)} />
        </FormField>
        <FormField label="Mobile" name="mobile" hint={editing ? "Clear to remove." : "Optional. Any Indian format."}>
          <Input id="mobile" type="tel" value={mobile} maxLength={20} onChange={(e) => setMobile(e.target.value)} placeholder="+91 98765 43210" />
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
