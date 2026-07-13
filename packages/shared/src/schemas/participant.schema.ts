import { z } from "zod";
import { ParticipantStatus } from "../constants/enums";

export const createParticipantSchema = z
  .object({
    userId: z.string().uuid().optional(),
    guestName: z.string().min(1).max(160).optional(),
    guestEmail: z.string().email().optional(),
    guestPhone: z.string().max(40).optional(),
    isGroupLeader: z.boolean().default(false),
    isDriver: z.boolean().default(false),
    driverLicenseNumber: z.string().max(60).optional(),
    emergencyContactName: z.string().max(160).optional(),
    emergencyContactPhone: z.string().max(40).optional(),
    dietaryNotes: z.string().max(1000).optional(),
  })
  .refine((data) => data.userId || data.guestName, {
    message: "Either userId or guestName is required",
    path: ["guestName"],
  });
export type CreateParticipantInput = z.infer<typeof createParticipantSchema>;

export const updateParticipantSchema = z.object({
  guestName: z.string().min(1).max(160).optional(),
  guestEmail: z.string().email().optional(),
  guestPhone: z.string().max(40).optional(),
  status: z.nativeEnum(ParticipantStatus).optional(),
  isGroupLeader: z.boolean().optional(),
  isDriver: z.boolean().optional(),
  driverLicenseNumber: z.string().max(60).optional(),
  emergencyContactName: z.string().max(160).optional(),
  emergencyContactPhone: z.string().max(40).optional(),
  dietaryNotes: z.string().max(1000).optional(),
  amountOwedMinor: z.number().int().nonnegative().optional(),
  amountPaidMinor: z.number().int().nonnegative().optional(),
});
export type UpdateParticipantInput = z.infer<typeof updateParticipantSchema>;

export const bulkInviteParticipantsSchema = z.object({
  participants: z
    .array(
      z.object({
        guestName: z.string().min(1).max(160),
        guestEmail: z.string().email().optional(),
        guestPhone: z.string().max(40).optional(),
      }),
    )
    .min(1)
    .max(200),
});
export type BulkInviteParticipantsInput = z.infer<typeof bulkInviteParticipantsSchema>;
