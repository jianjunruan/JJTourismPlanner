import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Response } from "express";
import { captureException } from "../../observability/sentry";

// Normalizes every error into the RFC7807-ish envelope documented in
// docs/03-api-design.md §1, so frontend error handling has one shape to
// deal with regardless of which layer threw.
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = isHttpException ? exception.getResponse() : null;

    const payload =
      typeof body === "object" && body !== null
        ? { statusCode, ...body }
        : {
            statusCode,
            error: isHttpException ? exception.constructor.name : "INTERNAL_SERVER_ERROR",
            message: isHttpException ? (body as string) : "An unexpected error occurred",
          };

    if (statusCode >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : exception);
      captureException(exception);
    }

    response.status(statusCode).json(payload);
  }
}
