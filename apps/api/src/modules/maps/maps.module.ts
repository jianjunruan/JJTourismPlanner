import { Module } from "@nestjs/common";
import { MapsController } from "./maps.controller";
import { MapsService } from "./maps.service";
import { GoogleMapsProvider } from "./providers/google-maps.provider";
import { TripsModule } from "../trips/trips.module";

@Module({
  imports: [TripsModule],
  controllers: [MapsController],
  providers: [MapsService, GoogleMapsProvider],
  exports: [GoogleMapsProvider, MapsService],
})
export class MapsModule {}
