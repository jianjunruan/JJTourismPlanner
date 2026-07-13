import { BadRequestException, PipeTransform } from "@nestjs/common";
import { ZodSchema } from "zod";

// Validates request bodies against a zod schema shared with the frontend
// (packages/shared) so validation rules live in exactly one place. Used as
// `@Body(new ZodValidationPipe(createTripSchema)) dto: CreateTripInput`.
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const fields: Record<string, string> = {};
      for (const issue of result.error.issues) {
        fields[issue.path.join(".") || "root"] = issue.message;
      }
      throw new BadRequestException({
        error: "VALIDATION_ERROR",
        message: "Request body failed validation",
        fields,
      });
    }
    return result.data;
  }
}
