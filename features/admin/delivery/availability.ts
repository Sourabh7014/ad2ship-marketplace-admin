import type { AvailabilityIssue, QuickDropAvailability, QuickDropCheck } from "@/types/delivery";

export function parseCheck(pin: string, lat: string, lng: string, includeRoadDistance = false): QuickDropCheck | string {
  const pincode = pin.trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return "Enter a valid 6-digit PIN.";
  if (!lat.trim() && !lng.trim() && !includeRoadDistance) return { pincode };
  if (includeRoadDistance && (!lat.trim() || !lng.trim())) return "Enter both coordinates to check road distance.";
  if (!lat.trim() || !lng.trim()) return "Enter both coordinates or leave both blank.";
  const latitude = Number(lat);
  const longitude = Number(lng);
  const decimal = /^-?([0-9]+(\.[0-9]+)?|\.[0-9]+)$/;
  if (!decimal.test(lat.trim()) || Math.abs(latitude) > 90)
    return "Enter a latitude between −90 and 90.";
  if (!decimal.test(lng.trim()) || Math.abs(longitude) > 180)
    return "Enter a longitude between −180 and 180.";
  return { pincode, latitude, longitude, ...(includeRoadDistance && { includeRoadDistance }) };
}

export const issueLabels: Record<AvailabilityIssue, string> = {
  TURNED_OFF: "Quick delivery is off",
  PINCODE_REQUIRED: "PIN required",
  PINCODE_NOT_SERVED: "No warehouse serves this PIN",
  PIN_PAUSED: "Service paused for this PIN",
  WAREHOUSE_UNAVAILABLE: "Warehouse unavailable",
  WAREHOUSE_LOCATION_MISSING: "Warehouse coordinates missing",
  NO_STOCK: "No sellable stock",
  CLOSED_TODAY: "Closed today",
  CUTOFF_PASSED: "Past the packing cutoff",
  NO_CAPACITY: "Daily capacity reached",
  QUICK_BUSY: "No rider can deliver in time",
  LOCATION_REQUIRED: "Delivery coordinates required",
  TOO_FAR: "Outside the delivery radius",
  NO_ROUTE: "No driving route found",
};

export function nextStep({ issue, riders, locationValidSeconds, maxDistanceKm, maxDeliveryMinutes }: QuickDropAvailability) {
  switch (issue) {
    case "QUICK_BUSY":
      if (!riders.registered)
        return "No riders registered. Add a rider, then ask them to sign in with OTP, allow location access and go on duty near the warehouse.";
      if (!riders.active) return "Check rider accounts and activate an available rider.";
      if (!riders.onDuty) return "Ask an active rider near the warehouse to go on duty in the rider app.";
      if (!riders.fresh)
        return `Check location access in the rider app. The last GPS update must be within ${locationValidSeconds} seconds.`;
      return `Check rider distance, open trips and packing time against the ${maxDeliveryMinutes} minute limit.`;
    case "PINCODE_NOT_SERVED":
    case "PIN_PAUSED":
      return "Review Quick Drop coverage for this PIN at an approved warehouse.";
    case "WAREHOUSE_UNAVAILABLE": return "Check seller status, warehouse approval and pickup settings.";
    case "WAREHOUSE_LOCATION_MISSING": return "Save the warehouse location on the map.";
    case "NO_STOCK": return "Check published products, active listings, reservations and safety stock.";
    case "CLOSED_TODAY": return "Check the warehouse’s weekly days off.";
    case "CUTOFF_PASSED": return "Check closing time and the time needed to pack an order.";
    case "NO_CAPACITY": return "Review today’s orders and the warehouse’s daily limit.";
    case "TOO_FAR": return `The delivery point must be within ${maxDistanceKm} km of a serving warehouse.`;
    case "LOCATION_REQUIRED": return "Enter the delivery point’s latitude and longitude and check again.";
    case "NO_ROUTE": return "Check the delivery and warehouse pins, then try again.";
    case "TURNED_OFF": return "The main switch controls Quick Drop across all service areas.";
    case "PINCODE_REQUIRED": return "Enter the customer’s delivery PIN.";
    default: return "";
  }
}
