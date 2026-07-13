import { Body, Controller, Get, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { generateDocumentSchema, GenerateDocumentInput } from "@tourism-planner/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/authenticated-user";
import { DocumentsService } from "./documents.service";

@Controller()
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get("trips/:tripId/documents")
  list(@Param("tripId") tripId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.documentsService.list(tripId, user);
  }

  @Post("trips/:tripId/documents/generate")
  generate(
    @Param("tripId") tripId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(generateDocumentSchema)) dto: GenerateDocumentInput,
  ) {
    return this.documentsService.generate(tripId, user, dto.type);
  }

  @Get("documents/:id/download")
  async download(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser, @Res() res: Response) {
    const { document, resolved } = await this.documentsService.getDownload(id, user);
    if (resolved.kind === "redirect") {
      return res.redirect(resolved.url);
    }
    res.setHeader("Content-Type", resolved.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${document.type.toLowerCase()}.pdf"`);
    return res.send(resolved.buffer);
  }
}
