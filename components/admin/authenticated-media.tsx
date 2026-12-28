"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  ImageOff,
  Loader2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  fetchAdminFileBlob,
  parseAdminApiError,
  type AdminApiError,
} from "@/lib/admin-api";
import { cn } from "@/lib/utils";

interface AuthenticatedImageProps {
  srcPath: string | null | undefined;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  onClick?: () => void;
}

export function AuthenticatedImage({
  srcPath,
  alt,
  className,
  fallbackClassName,
  onClick,
}: AuthenticatedImageProps) {
  const [result, setResult] = React.useState<{
    path: string;
    objectUrl: string | null;
    failed: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (!srcPath) return;

    const controller = new AbortController();
    let createdUrl: string | null = null;

    fetchAdminFileBlob(srcPath, controller.signal)
      .then((res) => {
        createdUrl = res.objectUrl;
        setResult({ path: srcPath, objectUrl: res.objectUrl, failed: false });
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setResult({ path: srcPath, objectUrl: null, failed: true });
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [srcPath]);

  if (!srcPath) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-600 rounded-lg border border-zinc-200/70 dark:border-zinc-800",
          fallbackClassName || className
        )}
      >
        <ImageOff className="h-4 w-4" />
      </div>
    );
  }

  const settledForCurrent = result?.path === srcPath ? result : null;
  if (!settledForCurrent) {
    return (
      <Skeleton className={cn("rounded-lg", fallbackClassName || className)} />
    );
  }

  if (settledForCurrent.failed || !settledForCurrent.objectUrl) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-600 rounded-lg border border-zinc-200/70 dark:border-zinc-800",
          fallbackClassName || className
        )}
      >
        <ImageOff className="h-4 w-4" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={settledForCurrent.objectUrl}
      alt={alt}
      onClick={onClick}
      className={cn(onClick && "cursor-zoom-in", className)}
    />
  );
}

interface FilePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  filePath: string | null;
  downloadName?: string;
}

function FilePreviewBody({
  title,
  subtitle,
  filePath,
  downloadName,
}: {
  title: string;
  subtitle?: string;
  filePath: string;
  downloadName?: string;
}) {
  const [retryToken, setRetryToken] = React.useState(0);
  const [zoomed, setZoomed] = React.useState(false);
  const [state, setState] = React.useState<{
    key: string;
    objectUrl: string | null;
    contentType: string;
    error: AdminApiError | null;
  } | null>(null);

  const requestKey = `${filePath}:${retryToken}`;

  React.useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;

    fetchAdminFileBlob(filePath, controller.signal)
      .then((res) => {
        createdUrl = res.objectUrl;
        setState({
          key: requestKey,
          objectUrl: res.objectUrl,
          contentType: res.contentType,
          error: null,
        });
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setState({
          key: requestKey,
          objectUrl: null,
          contentType: "",
          error: parseAdminApiError(err),
        });
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [filePath, requestKey]);

  const active = state?.key === requestKey ? state : null;
  const loading = !active;
  const objectUrl = active?.objectUrl ?? null;
  const contentType = active?.contentType ?? "";
  const error = active?.error ?? null;

  const isPdf = contentType.toLowerCase().includes("pdf");
  const isImage = contentType.toLowerCase().startsWith("image/");

  const handleDownload = () => {
    if (!objectUrl) return;
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = downloadName || title.replace(/\s+/g, "-").toLowerCase();
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <>
      <DialogHeader className="px-4 sm:px-6 py-4 pr-12 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <DialogTitle className="text-base font-semibold truncate">
            {title}
          </DialogTitle>
          {subtitle && (
            <DialogDescription className="text-xs truncate mt-0.5">
              {subtitle}
            </DialogDescription>
          )}
        </div>

        {objectUrl && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:pr-4">
            {isImage && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setZoomed((z) => !z)}
                className="h-8 gap-1.5 text-xs"
              >
                {zoomed ? (
                  <>
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" /> Fit
                  </>
                ) : (
                  <>
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" /> Zoom
                  </>
                )}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                window.open(objectUrl, "_blank", "noopener,noreferrer")
              }
              className="h-8 gap-1.5 text-xs"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleDownload}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download
            </Button>
          </div>
        )}
      </DialogHeader>

      <div className="flex-1 min-h-[340px] max-h-[75vh] overflow-auto bg-muted/60 flex items-center justify-center p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-zinc-500">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
            <p className="text-xs font-medium">Loading secure file...</p>
          </div>
        ) : error ? (
          <div className="max-w-md text-center space-y-3 bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-6 shadow-sm">
            <div className="mx-auto w-10 h-10 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Unable to load file
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {error.message}
              </p>
              {error.requestId && (
                <p className="text-[11px] font-mono text-rose-600 dark:text-rose-400 pt-1">
                  Request ID: {error.requestId}
                </p>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRetryToken((t) => t + 1)}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        ) : objectUrl ? (
          isPdf ? (
            <iframe
              src={objectUrl}
              title={title}
              className="w-full h-[68vh] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white"
            />
          ) : contentType.toLowerCase().startsWith("video/mp4") ? (
            <video controls playsInline aria-label={title} src={objectUrl} className="max-h-[68vh] w-full bg-black" />
          ) : isImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={objectUrl}
              alt={title}
              onClick={() => setZoomed((z) => !z)}
              className={cn(
                "rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-md transition-all",
                zoomed
                  ? "max-w-none cursor-zoom-out"
                  : "max-h-[68vh] max-w-full object-contain cursor-zoom-in"
              )}
            />
          ) : (
            <div className="text-center space-y-3 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6">
              <FileText className="h-10 w-10 mx-auto text-zinc-400" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  Preview unavailable for {contentType}
                </p>
                <p className="text-xs text-zinc-500">
                  Use Open or Download above to inspect this file.
                </p>
              </div>
            </div>
          )
        ) : null}
      </div>
    </>
  );
}

export function FilePreviewDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  filePath,
  downloadName,
}: FilePreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden gap-0">
        {open && filePath && (
          <FilePreviewBody
            key={filePath}
            title={title}
            subtitle={subtitle}
            filePath={filePath}
            downloadName={downloadName}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
