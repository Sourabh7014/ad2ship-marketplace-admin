import { useState } from "react";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Trash2, CheckCircle2, Power, HelpCircle, X } from "lucide-react";

export interface ConfirmDialogOptions {
  title: string;
  variant?: "destructive" | "success";
  description?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: (value?: any) => void | Promise<void>;
  showInput?: boolean;
  inputType?: "text" | "textarea";
  inputPlaceholder?: string;
  defaultValue?: string;
}

export const ConfirmDialog = ({
  options,
  onConfirm,
  closeModal: manualCloseModal,
}: {
  options: ConfirmDialogOptions;
  onConfirm?: (result: boolean) => void;
  closeModal?: (result: boolean) => void;
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [inputValue, setInputValue] = useState(options.defaultValue || "");
  const closeModal = onConfirm || manualCloseModal;

  const handleConfirm = async () => {
    setIsLoading(true);
    try {
      if (options.onConfirm) {
        await options.onConfirm(inputValue);
      }
      closeModal?.(true);
    } catch (error) {
      console.error("Confirmation API call failed:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    closeModal?.(false);
  };

  const titleLower = options.title.toLowerCase();
  const confirmTextLower = (options.confirmText || "").toLowerCase();
  
  const isDelete = titleLower.includes("delete") || confirmTextLower.includes("delete") || titleLower.includes("logout") || options.variant === "destructive";
  const isDeactivate = titleLower.includes("deactivate") || confirmTextLower.includes("deactivate");
  const isActivate = titleLower.includes("activate") || confirmTextLower.includes("activate") || options.title.includes("Activate");
  const isSuccess = options.variant === "success" || isActivate;

  let ActionIcon = HelpCircle;
  if (isDelete) {
    ActionIcon = Trash2;
  } else if (isDeactivate || isActivate) {
    ActionIcon = Power;
  } else if (isSuccess) {
    ActionIcon = CheckCircle2;
  }

  const theme = (() => {
    if (isDelete) {
      return {
        glow: "bg-rose-500/10 dark:bg-rose-500/5 blur-3xl",
        iconBg: "bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400",
        confirmBtn: "bg-rose-600 hover:bg-rose-700 text-white shadow-sm focus-visible:ring-rose-500/40",
        cancelBtn: "hover:bg-muted focus-visible:ring-ring",
      };
    }
    if (isDeactivate) {
      return {
        glow: "bg-amber-500/10 dark:bg-amber-500/5 blur-3xl",
        iconBg: "bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-600 dark:text-amber-400",
        confirmBtn: "bg-amber-600 hover:bg-amber-700 text-white shadow-sm focus-visible:ring-amber-500/40",
        cancelBtn: "hover:bg-muted focus-visible:ring-ring",
      };
    }
    if (isActivate || isSuccess) {
      return {
        glow: "bg-emerald-500/10 dark:bg-emerald-500/5 blur-3xl",
        iconBg: "bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-emerald-600 dark:text-emerald-400",
        confirmBtn: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm focus-visible:ring-emerald-500/40",
        cancelBtn: "hover:bg-muted focus-visible:ring-ring",
      };
    }
    return {
      glow: "bg-primary/10 blur-3xl",
      iconBg: "bg-primary/10 border border-primary/20 text-primary",
      confirmBtn: "bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm focus-visible:ring-ring",
      cancelBtn: "hover:bg-muted focus-visible:ring-ring",
    };
  })();

  const formatDescription = (text?: string) => {
    if (!text) return null;
    const parts = text.split(/("[^"]*")/g);
    return parts.map((part, index) => {
      if (part.startsWith('"') && part.endsWith('"')) {
        const cleanText = part.slice(1, -1);
        return (
          <span
            key={index}
            className={`font-semibold px-2 py-0.5 rounded-md border text-xs select-all inline-block mx-0.5 my-0.5 ${
              isDelete
                ? "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                : isDeactivate
                ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300"
                : "bg-primary/10 border-primary/20 text-primary"
            }`}
          >
            {cleanText}
          </span>
        );
      }
      return <span key={index} className="text-muted-foreground">{part}</span>;
    });
  };

  return (
    <div className="relative overflow-hidden select-none p-1">
      <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full pointer-events-none -z-10 ${theme.glow}`} />

      <DialogHeader className="flex flex-col items-center justify-center text-center">
        <div className="relative flex items-center justify-center mb-4 mt-1">
          <div className={`h-14 w-14 rounded-2xl flex items-center justify-center relative z-10 ${theme.iconBg}`}>
            <ActionIcon className="h-6 w-6" aria-hidden="true" />
          </div>
        </div>

        <DialogTitle className="text-lg sm:text-xl font-bold tracking-tight text-foreground leading-tight">
          {options.title}
        </DialogTitle>

        <DialogDescription className="text-sm font-normal leading-relaxed max-w-sm mt-2 block text-center">
          {formatDescription(options.description)}
        </DialogDescription>
      </DialogHeader>

      {options.showInput && (
        <div className="py-4 px-1">
          {options.inputType === "textarea" ? (
            <Textarea
              placeholder={options.inputPlaceholder || "Enter remarks..."}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="min-h-[100px] resize-none rounded-lg text-sm transition-colors"
              autoFocus
            />
          ) : (
            <Input
              placeholder={options.inputPlaceholder || "Enter value..."}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="rounded-lg text-sm transition-colors"
              autoFocus
            />
          )}
        </div>
      )}

      <DialogFooter className="flex flex-col-reverse sm:flex-row gap-2.5 sm:justify-center mt-6">
        <Button
          type="button"
          variant="outline"
          onClick={handleCancel}
          disabled={isLoading}
          className={`h-10 min-w-[115px] rounded-lg font-semibold text-xs cursor-pointer ${theme.cancelBtn}`}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {options.cancelText || "Cancel"}
        </Button>
        
        <Button
          type="button"
          onClick={handleConfirm}
          disabled={isLoading || (options.showInput && !inputValue.trim())}
          className={`h-10 min-w-[115px] rounded-lg font-semibold text-xs cursor-pointer border-0 ${theme.confirmBtn}`}
        >
          {isLoading ? (
            <svg
              className="animate-spin h-3.5 w-3.5 text-white"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
          ) : (
            <ActionIcon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {options.confirmText || "Confirm"}
        </Button>
      </DialogFooter>
    </div>
  );
};
