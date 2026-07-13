import { z } from "zod";
import { TripStatus } from "../constants/enums";

export const createTripSchema = z
  .object({
    name: z.string().min(1).max(160),
    destination: z.string().min(1).max(160),
    country: z.string().min(1).max(120),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    description: z.string().max(4000).optional(),
    coverImageUrl: z.string().url().optional(),
    maxParticipants: z.number().int().positive().optional(),
    baseCurrency: z.string().length(3).default("USD"),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "endDate must be on or after startDate",
    path: ["endDate"],
  });
export type CreateTripInput = z.infer<typeof createTripSchema>;

export const updateTripSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  destination: z.string().min(1).max(160).optional(),
  country: z.string().min(1).max(120).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  description: z.string().max(4000).optional(),
  coverImageUrl: z.string().url().optional(),
  maxParticipants: z.number().int().positive().optional(),
  status: z.nativeEnum(TripStatus).optional(),
});
export type UpdateTripInput = z.infer<typeof updateTripSchema>;
