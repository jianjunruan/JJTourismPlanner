import { Body, Controller, Get, Param, Patch } from "@nestjs/common";
import { updateBudgetSchema, UpdateBudgetInput } from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { BudgetService } from "./budget.service";

@Controller("trips/:tripId/budget")
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Get("summary")
  getSummary(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.budgetService.getSummary(tripId, user);
  }

  @Get("lines")
  getLines(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.budgetService.getLines(tripId, user);
  }

  @Patch()
  update(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateBudgetSchema)) dto: UpdateBudgetInput,
  ) {
    return this.budgetService.updateBudget(tripId, user, dto);
  }
}
