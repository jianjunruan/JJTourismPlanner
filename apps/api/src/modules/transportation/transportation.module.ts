import { Module } from "@nestjs/common";
import { TransportationController } from "./transportation.controller";
import { TransportationService } from "./transportation.service";
import { TripsModule } from "../trips/trips.module";
import { ParticipantsModule } from "../participants/participants.module";

@Module({
  imports: [TripsModule, ParticipantsModule],
  controllers: [TransportationController],
  providers: [TransportationService],
})
export class TransportationModule {}
