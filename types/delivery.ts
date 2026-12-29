import type { DeliveryType, Id, IsoDate } from "./admin";

// Quick Drop: settings, riders, their cash and delivery trips.

export interface QuickDropLimits {
  /** The delivery time check. false: same-day keeps its old promise, without rider scheduling. */
  isEtaEnabled: boolean;
  nearbyOnly: boolean;
  /** The buffer is included. */
  maxDeliveryMinutes: number;
  /** From the store to the customer, in a straight line. */
  maxDistanceKm: number;
  bufferMinutes: number;
  minutesPerKm: number;
  pickupMinutes: number;
  handoverMinutes: number;
  maxPickupsPerTrip: number;
  locationValidSeconds: number;
}

export interface QuickDropSettings extends QuickDropLimits {
  updatedAt: IsoDate;
  /** Why shoppers may not see quick delivery with these settings, as text to show. */
  warnings: string[];
}

export type QuickDropCheck = {
  pincode: string;
  latitude?: number;
  longitude?: number;
  includeRoadDistance?: boolean;
};

export type AvailabilityIssue =
  | "TURNED_OFF" | "PINCODE_REQUIRED" | "PINCODE_NOT_SERVED" | "PIN_PAUSED"
  | "WAREHOUSE_UNAVAILABLE" | "WAREHOUSE_LOCATION_MISSING" | "NO_STOCK"
  | "CLOSED_TODAY" | "CUTOFF_PASSED" | "NO_CAPACITY"
  | "QUICK_BUSY" | "LOCATION_REQUIRED" | "TOO_FAR" | "NO_ROUTE";

export interface QuickDropAvailability {
  pincode: string;
  checkedAt: IsoDate;
  hasCoordinates: boolean;
  enabled: boolean;
  etaEnabled: boolean;
  nearbyOnly: boolean;
  maxDistanceKm: number;
  maxDeliveryMinutes: number;
  locationValidSeconds: number;
  riders: { registered: number; active: number; onDuty: number; fresh: number };
  inStockProducts: number;
  visibleProducts: number;
  issue: AvailabilityIssue | null;
  warehouses: {
    name: string;
    code: string;
    products: number | null;
    units: number | null;
    issue: AvailabilityIssue | null;
    etaMinutes: number | null;
    roadDistanceKm?: number | null;
  }[];
}

export type RiderStatus = "ACTIVE" | "INACTIVE";
export type RiderVehicle = "MOTORCYCLE" | "SCOOTER" | "ELECTRIC" | "BICYCLE";

export interface Rider {
  id: Id;
  name: string;
  phone: string;
  status: RiderStatus;
  vehicle: RiderVehicle;
  vehicleNumber: string | null;
  note: string | null;
  /** On duty, as the rider set it. */
  isOnline: boolean;
  location: { latitude: number; longitude: number; recordedAt: IsoDate } | null;
  openTrips: number;
  /** Rupees the rider still has to hand in. */
  cashBalance: number;
  lastLoginAt: IsoDate | null;
  createdAt: IsoDate;
}

export interface RiderCash {
  balance: number;
  collected: number;
  deposited: number;
  /** The latest 50. */
  entries: {
    id: Id;
    type: "COLLECTED" | "DEPOSITED";
    amount: number;
    tripNumber: string | null;
    note: string | null;
    createdAt: IsoDate;
  }[];
}

export type TripStatus =
  | "UNASSIGNED"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "RETURNING"
  | "COMPLETED"
  | "RETURNED"
  | "CANCELLED";

export type DeliveryFailure =
  | "CUSTOMER_UNAVAILABLE"
  | "CUSTOMER_REFUSED"
  | "ADDRESS_NOT_FOUND"
  | "PAYMENT_NOT_READY"
  | "OTHER";

export interface TripStop {
  id: Id;
  sequence: number;
  type: "PICKUP" | "DROP" | "RETURN";
  status: "PENDING" | "DONE" | "FAILED" | "CANCELLED";
  latitude: number | null;
  longitude: number | null;
  readyAt: IsoDate | null;
  completedAt: IsoDate | null;
  place: { name: string; contactName: string; phone: string; address: string } | null;
  /** null for the customer's stop. */
  package: {
    id: Id;
    fulfillmentNumber: string;
    sellerName: string;
    status: string;
    statusLabel: string;
    isPacked: boolean;
    items: { id: Id; productTitle: string; size: string; colour: string; quantity: number }[];
  } | null;
}

export interface Trip {
  id: Id;
  tripNumber: string;
  orderId: Id;
  orderNumber: string;
  status: TripStatus;
  statusLabel: string;
  isOpen: boolean;
  promisedBy: IsoDate;
  isLate: boolean;
  /** Rupees to take at the door; 0 = nothing. */
  cashToCollect: number;
  codCollected: number | null;
  failure: DeliveryFailure | null;
  failureLabel: string | null;
  rider: { id: Id; name: string; phone: string; vehicle: RiderVehicle } | null;
  /** Wrong delivery codes; at 5 only an admin can close the delivery. */
  codeAttempts: number;
  note: string | null;
  assignedAt: IsoDate | null;
  startedAt: IsoDate | null;
  closedAt: IsoDate | null;
  createdAt: IsoDate;
  stops: TripStop[];
}

/** A package no rider and no courier has yet. */
export interface WaitingPackage {
  id: Id;
  fulfillmentNumber: string;
  orderId: Id;
  orderNumber: string;
  deliveryType: DeliveryType;
  status: string;
  statusLabel: string;
  sellerName: string;
  warehouseName: string;
  pincode: string;
  packBy: IsoDate;
  promisedBy: IsoDate;
}
