import { z } from "zod";
import { BudgetCategory, ItineraryItemStatus, ItineraryItemType } from "../constants/enums";

export const createItineraryItemSchema = z
  .object({
    dayId: z.string().uuid(),
    type: z.nativeEnum(ItineraryItemType),
    budgetCategory: z.nativeEnum(BudgetCategory).default(BudgetCategory.MISCELLANEOUS),
    title: z.string().min(1).max(200),
    description: z.string().max(4000).optional(),
    startDateTime: z.coerce.date(),
    endDateTime: z.coerce.date(),
    status: z.nativeEnum(ItineraryItemStatus).default(ItineraryItemStatus.PLANNED),
    location: z.string().max(300).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    googleMapsUrl: z.string().url().optional(),
    estimatedCostMinor: z.number().int().nonnegative().default(0),
    actualCostMinor: z.number().int().nonnegative().optional(),
    currency: z.string().length(3).default("USD"),
    colorTag: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
    notes: z.string().max(4000).optional(),
  })
  .refine((data) => data.endDateTime >= data.startDateTime, {
    message: "endDateTime must be on or after startDateTime",
    path: ["endDateTime"],
  });
export type CreateItineraryItemInput = z.infer<typeof createItineraryItemSchema>;

export const updateItineraryItemSchema = createItineraryItemSchema.innerType().partial();
export type UpdateItineraryItemInput = z.infer<typeof updateItineraryItemSchema>;

export const reorderItineraryItemsSchema = z.object({
  moves: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        dayId: z.string().uuid(),
        sortOrder: z.number().int().nonnegative(),
      }),
    )
    .min(1),
});
export type ReorderItineraryItemsInput = z.infer<typeof reorderItineraryItemsSchema>;
