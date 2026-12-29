import { adminListRequest, adminRequest } from "@/lib/admin-api";
import type { PaginatedResult } from "@/types/admin";
import type {
  DeliveryFailure,
  QuickDropAvailability,
  QuickDropCheck,
  QuickDropLimits,
  QuickDropSettings,
  Rider,
  RiderCash,
  RiderStatus,
  RiderVehicle,
  Trip,
  TripStatus,
  WaitingPackage,
} from "@/types/delivery";

export interface RiderForm {
  name: string;
  phone: string;
  vehicle: RiderVehicle;
  vehicleNumber: string;
  note: string;
}

const riderBody = (form: RiderForm) => ({
  name: form.name.trim(),
  phone: form.phone.trim(),
  vehicle: form.vehicle,
  vehicleNumber: form.vehicleNumber.trim() || null,
  note: form.note.trim() || null,
});

/** settings.manage */
export const quickDropService = {
  checkAvailability(input: QuickDropCheck) {
    return adminRequest<QuickDropAvailability>({
      method: "POST",
      url: "/settings/quick-drop/availability",
      data: { ...input },
    });
  },

  get() {
    return adminRequest<QuickDropSettings>({ method: "GET", url: "/settings/quick-drop" });
  },

  /** The whole form. Orders that are already placed keep their time. */
  save(limits: QuickDropLimits) {
    return adminRequest<QuickDropSettings>({
      method: "PUT",
      url: "/settings/quick-drop",
      data: { ...limits },
    });
  },
};

/** delivery.manage */
export const ridersAdminService = {
  list(
    query: {
      status?: RiderStatus;
      isOnline?: boolean;
      dispatchable?: boolean;
      q?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<Rider>> {
    return adminListRequest<"riders", Rider>({
      url: "/riders",
      listKey: "riders",
      params: { ...query, q: query.q?.trim() },
    });
  },

  get(id: string) {
    return adminRequest<Rider>({ method: "GET", url: `/riders/${id}` });
  },

  create(form: RiderForm) {
    return adminRequest<Rider>({ method: "POST", url: "/riders", data: riderBody(form) });
  },

  /** An emptied vehicle number or note is cleared. */
  update(id: string, form: RiderForm) {
    return adminRequest<Rider>({
      method: "PATCH",
      url: `/riders/${id}`,
      data: riderBody(form),
      keepNulls: true,
    });
  },

  /** INACTIVE logs the rider out; refused while deliveries are open. */
  setStatus(id: string, status: RiderStatus) {
    return adminRequest<Rider>({ method: "PATCH", url: `/riders/${id}`, data: { status } });
  },

  cash(id: string) {
    return adminRequest<RiderCash>({ method: "GET", url: `/riders/${id}/cash` });
  },

  deposit(id: string, body: { amount: number; note?: string }) {
    return adminRequest<RiderCash>({
      method: "POST",
      url: `/riders/${id}/cash-deposits`,
      data: { amount: body.amount, note: body.note?.trim() },
    });
  },
};

/** delivery.manage. The steps of a trip are for a rider whose app cannot do them. */
export const tripsAdminService = {
  list(
    query: {
      status?: TripStatus;
      open?: boolean;
      riderId?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResult<Trip>> {
    return adminListRequest<"trips", Trip>({
      url: "/delivery-trips",
      listKey: "trips",
      params: { ...query, q: query.q?.trim() },
    });
  },

  /** `standard`: standard packages as well, not only quick ones. */
  waiting(
    query: { standard?: boolean; page?: number; limit?: number } = {}
  ): Promise<PaginatedResult<WaitingPackage>> {
    return adminListRequest<"packages", WaitingPackage>({
      url: "/delivery-trips/waiting-packages",
      listKey: "packages",
      params: { ...query },
    });
  },

  get(id: string) {
    return adminRequest<Trip>({ method: "GET", url: `/delivery-trips/${id}` });
  },

  create(body: { fulfillmentIds: string[]; riderId?: string }) {
    return adminRequest<Trip>({ method: "POST", url: "/delivery-trips", data: { ...body } });
  },

  assign(id: string, body: { riderId: string; reason?: string }) {
    return adminRequest<Trip>({
      method: "POST",
      url: `/delivery-trips/${id}/assign`,
      data: { riderId: body.riderId, reason: body.reason?.trim() },
    });
  },

  /** Before the first pickup only. The order stays; its packages can go another way. */
  cancel(id: string, reason: string) {
    return adminRequest<Trip>({
      method: "POST",
      url: `/delivery-trips/${id}/cancel`,
      data: { reason },
    });
  },

  pickup(id: string, stopId: string, reason: string) {
    return adminRequest<Trip>({
      method: "POST",
      url: `/delivery-trips/${id}/stops/${stopId}/pickup`,
      data: { reason },
    });
  },

  deliver(id: string, body: { reason: string; codCollected?: number }) {
    return adminRequest<Trip>({
      method: "POST",
      url: `/delivery-trips/${id}/deliver`,
      data: { ...body },
    });
  },

  fail(id: string, body: { failure: DeliveryFailure; reason: string }) {
    return adminRequest<Trip>({
      method: "POST",
      url: `/delivery-trips/${id}/fail`,
      data: { ...body },
    });
  },

  returned(id: string, stopId: string, reason: string) {
    return adminRequest<Trip>({
      method: "POST",
      url: `/delivery-trips/${id}/stops/${stopId}/return`,
      data: { reason },
    });
  },
};
