import { Controller, Get, Param, Post, Query } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { MapsService } from "./maps.service";

@Controller()
export class MapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Get("maps/geocode")
  geocode(@Query("address") address: string) {
    return this.mapsService.geocode(address);
  }

  @Get("maps/places/search")
  placesSearch(@Query("query") query: string, @Query("near") near?: string) {
    return this.mapsService.placesSearch(query, near);
  }

  @Get("maps/nearby")
  nearby(@Query("lat") lat: string, @Query("lng") lng: string, @Query("type") type?: string) {
    return this.mapsService.nearby(Number(lat), Number(lng), type);
  }

  @Get("trips/:tripId/route")
  getRoute(@Param("tripId") tripId: string, @Query("date") date: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mapsService.getRouteForDay(tripId, date, user);
  }

  @Post("trips/:tripId/route/optimize")
  optimize(@Param("tripId") tripId: string, @Query("dayId") dayId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mapsService.optimizeRoute(tripId, dayId, user);
  }
}
