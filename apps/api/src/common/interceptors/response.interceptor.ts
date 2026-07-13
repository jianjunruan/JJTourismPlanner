import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from "@nestjs/common";
import { map, Observable } from "rxjs";

// Wraps every successful response in the { data } envelope documented in
// docs/03-api-design.md §14. Skips wrapping if a handler already returned
// a pre-shaped { data, nextCursor } page (list endpoints build that shape
// themselves so they can attach the pagination cursor).
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((result) => {
        if (result && typeof result === "object" && "data" in result) {
          return result;
        }
        return { data: result };
      }),
    );
  }
}
