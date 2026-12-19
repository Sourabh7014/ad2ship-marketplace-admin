"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  getFieldErrorsMap,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { ErrorBanner } from "./error-banner";

interface FormDialogContextValue {
  fieldErrors: Record<string, string>;
}

const FormDialogContext = React.createContext<FormDialogContextValue>({
  fieldErrors: {},
});

export type FormDialogTone = "default" | "approve" | "danger" | "warning";

const TONE_CLASSES: Record<FormDialogTone, string> = {
  default: "",
  approve: "bg-[#146C36] hover:bg-[#10572B] text-white",
  danger: "bg-[#B91C1C] hover:bg-[#991B1B] text-white",
  warning: "bg-[#8A5300] hover:bg-[#6E4200] text-white",
};

const SIZE_CLASSES = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-4xl",
} as const;

export interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  submitLabel: string;
  tone?: FormDialogTone;
  size?: keyof typeof SIZE_CLASSES;
  /** Shown above the fields: what the action does. */
  notice?: React.ReactNode;
  submitDisabled?: boolean;
  /**
   * Resolve to close the dialog. Throw (an AdminApiError, or clientValidationError) to keep it
   * open: the message shows as a banner and field errors under their fields.
   */
  onSubmit: () => Promise<void>;
  children?: React.ReactNode;
}

/** Dialog with a form, submit state, API error banner and per-field errors. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  tone = "default",
  size = "md",
  notice,
  submitDisabled,
  onSubmit,
  children,
}: FormDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);
  const [apiError, setApiError] = React.useState<AdminApiError | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  const handleOpenChange = (next: boolean) => {
    if (submitting) return;
    if (!next) {
      setApiError(null);
      setFieldErrors({});
    }
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (submitting) return;
    setSubmitting(true);
    setApiError(null);
    setFieldErrors({});
    try {
      await onSubmit();
      setSubmitting(false);
      onOpenChange(false);
    } catch (err) {
      const parsed = parseAdminApiError(err);
      setApiError(parsed);
      setFieldErrors(getFieldErrorsMap(parsed));
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn("max-h-[90vh] overflow-y-auto", SIZE_CLASSES[size])}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : (
            <DialogDescription className="sr-only">{title}</DialogDescription>
          )}
        </DialogHeader>

        <FormDialogContext.Provider value={{ fieldErrors }}>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {apiError && <ErrorBanner error={apiError} />}

            {notice && (
              <div className="rounded-xl border border-[var(--admin-info-border,#B8D9EE)] bg-[var(--admin-info-bg,#F0F7FC)] px-3.5 py-2.5 text-xs text-[var(--admin-info-fg,#0369A1)] leading-relaxed">
                {notice}
              </div>
            )}

            {children}

            <DialogFooter className="gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting || submitDisabled}
                className={cn("gap-1.5", TONE_CLASSES[tone])}
              >
                {submitting && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </FormDialogContext.Provider>
      </DialogContent>
    </Dialog>
  );
}

interface FormFieldProps {
  label: React.ReactNode;
  /** The request field: its API error shows under the input. Also used as the input id. */
  name?: string;
  required?: boolean;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  name,
  required,
  hint,
  className,
  children,
}: FormFieldProps) {
  const { fieldErrors } = React.useContext(FormDialogContext);
  const error = name ? fieldErrors[name] : undefined;

  return (
    <div className={cn("space-y-1.5 min-w-0", className)}>
      <Label htmlFor={name} className="text-[13px] font-medium text-foreground">
        {label}
        {required ? (
          <span className="text-[var(--admin-danger-fg,#B91C1C)]"> *</span>
        ) : null}
      </Label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground leading-relaxed">{hint}</p>
      ) : null}
    </div>
  );
}

interface SwitchFieldProps {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  name?: string;
  disabled?: boolean;
}

export function SwitchField({
  label,
  description,
  checked,
  onCheckedChange,
  name,
  disabled,
}: SwitchFieldProps) {
  const { fieldErrors } = React.useContext(FormDialogContext);
  const error = name ? fieldErrors[name] : undefined;
  const id = React.useId();

  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5">
      <div className="space-y-0.5 min-w-0">
        <Label htmlFor={id} className="text-[13px] font-medium text-foreground">
          {label}
        </Label>
        {description && (
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        )}
        {error && (
          <p className="text-xs font-medium text-[var(--admin-danger-fg,#B91C1C)]">{error}</p>
        )}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </div>
  );
}
