import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import {
  createItineraryItemSchema,
  CreateItineraryItemInput,
  reorderItineraryItemsSchema,
  ReorderItineraryItemsInput,
  updateItineraryItemSchema,
  UpdateItineraryItemInput,
} from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { ItineraryService } from "./itinerary.service";
import { ItineraryGateway } from "./itinerary.gateway";

@Controller("trips/:tripId")
export class ItineraryController {
  constructor(
    private readonly itineraryService: ItineraryService,
    private readonly gateway: ItineraryGateway,
  ) {}

  @Get("itinerary")
  getFullItinerary(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.itineraryService.getFullItinerary(tripId, user);
  }

  @Get("days")
  listDays(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.itineraryService.listDays(tripId, user);
  }

  @Patch("days/:dayId")
  updateDay(
    @Param("tripId") tripId: string,
    @Param("dayId") dayId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { title?: string; notes?: string },
  ) {
    return this.itineraryService.updateDay(tripId, dayId, user, body);
  }

  @Post("itinerary/items")
  async createItem(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createItineraryItemSchema)) dto: CreateItineraryItemInput,
  ) {
    const item = await this.itineraryService.createItem(tripId, user, dto);
    this.gateway.emitItemCreated(tripId, item);
    return item;
  }

  @Patch("itinerary/items/:itemId")
  async updateItem(
    @Param("tripId") tripId: string,
    @Param("itemId") itemId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateItineraryItemSchema)) dto: UpdateItineraryItemInput,
  ) {
    const item = await this.itineraryService.updateItem(tripId, itemId, user, dto);
    this.gateway.emitItemUpdated(tripId, item);
    return item;
  }

  @Post("itinerary/items/:itemId/duplicate")
  async duplicateItem(
    @Param("tripId") tripId: string,
    @Param("itemId") itemId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body("targetDayId") targetDayId: string | undefined,
  ) {
    const item = await this.itineraryService.duplicateItem(tripId, itemId, user, targetDayId);
    this.gateway.emitItemCreated(tripId, item);
    return item;
  }

  @Patch("itinerary/items/reorder")
  async reorder(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(reorderItineraryItemsSchema)) dto: ReorderItineraryItemsInput,
  ) {
    const result = await this.itineraryService.reorderItems(tripId, user, dto);
    this.gateway.emitItemsReordered(tripId, dto.moves);
    return result;
  }

  @Delete("itinerary/items/:itemId")
  async deleteItem(@Param("tripId") tripId: string, @Param("itemId") itemId: string, @CurrentUser() user: AuthenticatedUser) {
    const result = await this.itineraryService.deleteItem(tripId, itemId, user);
    this.gateway.emitItemDeleted(tripId, itemId);
    return result;
  }
}
