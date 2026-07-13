import { z } from "zod";

export const updateBudgetSchema = z.object({
  totalBudgetMinor: z.number().int().nonnegative().optional(),
  baseCurrency: z.string().length(3).optional(),
});
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
