"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const subscribeNoop = () => () => {};

export function ThemeSwitcher() {
  const { setTheme, resolvedTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  if (!mounted) {
    return <div className="h-8 w-[52px] shrink-0 rounded-full border border-border bg-muted/40" aria-hidden="true" />;
  }

  const isDark = resolvedTheme === "dark";

  const toggle = () => setTheme(isDark ? "light" : "dark");

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
      className={cn(
        "relative inline-flex h-8 w-[52px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        isDark
          ? "border-primary/50 bg-primary/15"
          : "border-amber-300/90 bg-amber-50"
      )}
    >
      {/* Track icons */}
      <Sun
        aria-hidden="true"
        className={cn(
          "absolute left-1.5 h-3.5 w-3.5 transition-all duration-200",
          isDark ? "opacity-0 scale-50" : "opacity-75 scale-100 text-amber-600"
        )}
      />
      <Moon
        aria-hidden="true"
        className={cn(
          "absolute right-1.5 h-3.5 w-3.5 transition-all duration-200",
          isDark ? "opacity-80 scale-100 text-brandblue-300" : "opacity-0 scale-50"
        )}
      />

      {/* Thumb */}
      <span
        className={cn(
          "absolute h-5 w-5 rounded-full shadow-sm transition-transform duration-200 flex items-center justify-center",
          isDark
            ? "translate-x-[26px] bg-primary"
            : "translate-x-[3px] bg-amber-500"
        )}
      >
        {isDark ? (
          <Moon className="h-3 w-3 text-white" aria-hidden="true" />
        ) : (
          <Sun className="h-3 w-3 text-white" aria-hidden="true" />
        )}
      </span>
    </button>
  );
}
