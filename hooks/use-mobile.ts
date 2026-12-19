import * as React from "react"

const MOBILE_BREAKPOINT = 768
const TABLET_BREAKPOINT = 1024

function subscribeMedia(callback: () => void) {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
  mql.addEventListener("change", callback)
  window.addEventListener("resize", callback)
  return () => {
    mql.removeEventListener("change", callback)
    window.removeEventListener("resize", callback)
  }
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribeMedia,
    () => window.innerWidth < MOBILE_BREAKPOINT,
    () => false
  )
}

export function useDeviceType(initialDevice: 'mobile' | 'tablet' | 'desktop' = "desktop") {
  return React.useSyncExternalStore(
    subscribeMedia,
    () => {
      const width = window.innerWidth
      if (width < MOBILE_BREAKPOINT) return "mobile"
      if (width < TABLET_BREAKPOINT) return "tablet"
      return "desktop"
    },
    () => initialDevice
  )
}
