import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ItineraryController } from "./itinerary.controller";
import { ItineraryService } from "./itinerary.service";
import { ItineraryGateway } from "./itinerary.gateway";
import { TripsModule } from "../trips/trips.module";

@Module({
  imports: [TripsModule, JwtModule.register({})],
  controllers: [ItineraryController],
  providers: [ItineraryService, ItineraryGateway],
})
export class ItineraryModule {}
