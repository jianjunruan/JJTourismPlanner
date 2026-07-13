import { z } from "zod";
import { TransportMode } from "../constants/enums";

export const createTransportationBookingSchema = z
  .object({
    mode: z.nativeEnum(TransportMode),
    provider: z.string().max(160).optional(),
    bookingReference: z.string().max(120).optional(),
    pickupLocation: z.string().min(1).max(300),
    dropoffLocation: z.string().min(1).max(300),
    departureDateTime: z.coerce.date(),
    arrivalDateTime: z.coerce.date(),
    costMinor: z.number().int().nonnegative().default(0),
    currency: z.string().length(3).default("USD"),
    vehicleId: z.string().uuid().optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine((data) => data.arrivalDateTime >= data.departureDateTime, {
    message: "arrivalDateTime must be on or after departureDateTime",
    path: ["arrivalDateTime"],
  });
export type CreateTransportationBookingInput = z.infer<typeof createTransportationBookingSchema>;

export const updateTransportationBookingSchema = z.object({
  mode: z.nativeEnum(TransportMode).optional(),
  provider: z.string().max(160).optional(),
  bookingReference: z.string().max(120).optional(),
  pickupLocation: z.string().min(1).max(300).optional(),
  dropoffLocation: z.string().min(1).max(300).optional(),
  departureDateTime: z.coerce.date().optional(),
  arrivalDateTime: z.coerce.date().optional(),
  costMinor: z.number().int().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  vehicleId: z.string().uuid().nullable().optional(),
  notes: z.string().max(2000).optional(),
});
export type UpdateTransportationBookingInput = z.infer<typeof updateTransportationBookingSchema>;

export const createVehicleSchema = z.object({
  type: z.string().min(1).max(80),
  plateNumber: z.string().max(40).optional(),
  capacity: z.number().int().positive(),
  driverParticipantId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional(),
});
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
