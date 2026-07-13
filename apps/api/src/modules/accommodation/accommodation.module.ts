import { Module } from "@nestjs/common";
import { AccommodationController } from "./accommodation.controller";
import { AccommodationService } from "./accommodation.service";
import { TripsModule } from "../trips/trips.module";
import { ParticipantsModule } from "../participants/participants.module";

@Module({
  imports: [TripsModule, ParticipantsModule],
  controllers: [AccommodationController],
  providers: [AccommodationService],
})
export class AccommodationModule {}
