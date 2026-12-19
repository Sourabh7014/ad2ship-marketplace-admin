import type { HomeDraft, HomePlatformPath } from "@/types/homepages";

export interface DraftConflictInfo {
  code: string;
  message: string;
  latestRevision?: number;
}

export interface DraftErrorLike {
  statusCode?: number;
  code?: string;
  message?: string;
  details?: {
    revision?: number;
    blockers?: string[];
    [key: string]: unknown;
  };
}

/**
 * Serializes draft mutations per platform so concurrent clicks never race with stale revisions.
 * Stops queued writes immediately on `409 HOMEPAGE_DRAFT_CHANGED` or `HOMEPAGE_NO_DRAFT`.
 */
export class DraftMutationController {
  private chain: Promise<unknown> = Promise.resolve();
  private haltedReason: string | null = null;
  public platform: HomePlatformPath;
  private getLatestRevision: () => number | null;

  constructor(
    platform: HomePlatformPath,
    getLatestRevision: () => number | null
  ) {
    this.platform = platform;
    this.getLatestRevision = getLatestRevision;
  }

  clearHalt() {
    this.haltedReason = null;
  }

  isHalted(): boolean {
    return this.haltedReason !== null;
  }

  enqueue<T>(
    run: (revision: number) => Promise<T>,
    handlers?: {
      onConflict?: (err: DraftErrorLike) => void | Promise<void>;
      onNoDraft?: (err: DraftErrorLike) => void | Promise<void>;
    }
  ): Promise<T> {
    const taskPlatform = this.platform;

    const next = this.chain.then(async () => {
      if (this.platform !== taskPlatform) {
        throw { code: "STALE_PLATFORM", statusCode: 0, message: "Platform switched." };
      }
      if (this.haltedReason) {
        throw {
          code: this.haltedReason,
          statusCode: 409,
          message: "Draft state changed. Reload and review before retrying.",
        };
      }
      const revision = this.getLatestRevision();
      if (revision === null) {
        throw {
          code: "HOMEPAGE_NO_DRAFT",
          statusCode: 404,
          message: "There is no active draft to update.",
        };
      }

      try {
        return await run(revision);
      } catch (err) {
        const apiErr = err as DraftErrorLike;
        if (apiErr?.code === "HOMEPAGE_DRAFT_CHANGED") {
          this.haltedReason = "HOMEPAGE_DRAFT_CHANGED";
          await handlers?.onConflict?.(apiErr);
        } else if (apiErr?.code === "HOMEPAGE_NO_DRAFT") {
          this.haltedReason = "HOMEPAGE_NO_DRAFT";
          await handlers?.onNoDraft?.(apiErr);
        }
        throw err;
      }
    });

    // Keep chain alive even if one operation rejects
    this.chain = next.catch(() => undefined);
    return next;
  }
}

export function applyReturnedDraft(
  current: HomeDraft | null,
  returned: HomeDraft | null,
  expectedPlatform: HomePlatformPath
): HomeDraft | null {
  if (!returned) return null;
  if (returned.platform.toLowerCase() !== expectedPlatform) return current;
  return returned;
}
