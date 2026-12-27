import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { ApiSuccessBody, Pagination } from '@liiv/shared';
import type { Request } from 'express';
import { map, Observable } from 'rxjs';
import { requestIdOf } from './request-id';

/** Return this from a handler to put items in `data` and paging in `meta`. */
export class Page<T> {
  constructor(
    readonly items: T[],
    readonly pagination: Pagination,
  ) {}
}

/** Wraps handler results in the standard `{ data, meta }` envelope. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor<unknown, ApiSuccessBody<unknown>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiSuccessBody<unknown>> {
    const requestId = requestIdOf(context.switchToHttp().getRequest<Request>());
    return next
      .handle()
      .pipe(
        map((result: unknown) =>
          result instanceof Page
            ? { data: result.items, meta: { requestId, pagination: result.pagination } }
            : { data: result, meta: { requestId } },
        ),
      );
  }
}
