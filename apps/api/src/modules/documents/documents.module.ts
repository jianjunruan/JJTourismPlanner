import { Module } from "@nestjs/common";
import { DocumentsController } from "./documents.controller";
import { DocumentsService } from "./documents.service";
import { TripsModule } from "../trips/trips.module";
import { BudgetModule } from "../budget/budget.module";

@Module({
  imports: [TripsModule, BudgetModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
})
export class DocumentsModule {}
