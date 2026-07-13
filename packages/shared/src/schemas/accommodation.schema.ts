import { z } from "zod";
import { AccommodationType } from "../constants/enums";

export const createAccommodationBookingSchema = z
  .object({
    name: z.string().min(1).max(200),
    type: z.nativeEnum(AccommodationType),
    address: z.string().max(300).optional(),
    googleMapsUrl: z.string().url().optional(),
    checkInDate: z.coerce.date(),
    checkOutDate: z.coerce.date(),
    bookingReference: z.string().max(120).optional(),
    costMinor: z.number().int().nonnegative().default(0),
    currency: z.string().length(3).default("USD"),
    notes: z.string().max(2000).optional(),
  })
  .refine((data) => data.checkOutDate >= data.checkInDate, {
    message: "checkOutDate must be on or after checkInDate",
    path: ["checkOutDate"],
  });
export type CreateAccommodationBookingInput = z.infer<typeof createAccommodationBookingSchema>;

export const updateAccommodationBookingSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  type: z.nativeEnum(AccommodationType).optional(),
  address: z.string().max(300).optional(),
  googleMapsUrl: z.string().url().optional(),
  checkInDate: z.coerce.date().optional(),
  checkOutDate: z.coerce.date().optional(),
  bookingReference: z.string().max(120).optional(),
  costMinor: z.number().int().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  notes: z.string().max(2000).optional(),
});
export type UpdateAccommodationBookingInput = z.infer<typeof updateAccommodationBookingSchema>;

export const createRoomSchema = z.object({
  label: z.string().min(1).max(80),
  roomType: z.string().max(80).optional(),
  capacity: z.number().int().positive().default(2),
});
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
