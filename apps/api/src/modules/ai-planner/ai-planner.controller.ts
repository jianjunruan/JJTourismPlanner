import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import {
  applyAiSuggestionSchema,
  ApplyAiSuggestionInput,
  generateAiItinerarySchema,
  GenerateAiItineraryInput,
} from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { AiPlannerService } from "./ai-planner.service";

@Controller("ai/planner")
export class AiPlannerController {
  constructor(private readonly aiPlannerService: AiPlannerService) {}

  @Post("generate")
  @HttpCode(HttpStatus.ACCEPTED)
  generate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(generateAiItinerarySchema)) dto: GenerateAiItineraryInput,
  ) {
    return this.aiPlannerService.generate(user, dto);
  }

  @Get("requests/:id")
  getRequest(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.aiPlannerService.getRequest(id, user);
  }

  @Post("requests/:id/apply")
  apply(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(applyAiSuggestionSchema)) dto: ApplyAiSuggestionInput,
  ) {
    return this.aiPlannerService.applyToTrip(id, user, dto);
  }
}
