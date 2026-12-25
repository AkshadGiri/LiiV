import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { ApiSuccessBody } from '@liiv/shared';
import type { Request } from 'express';
import { map, Observable } from 'rxjs';
import { requestIdOf } from './request-id';

/** Wraps handler results in the standard `{ data, meta }` envelope. */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiSuccessBody<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiSuccessBody<T>> {
    const request = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(map((data) => ({ data, meta: { requestId: requestIdOf(request) } })));
  }
}
