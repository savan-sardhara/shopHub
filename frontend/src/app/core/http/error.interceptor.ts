import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

const credentialUrls = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/resend-verification',
];

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((error: unknown) => {
      const isCredentialRequest = credentialUrls.some((url) => req.url.includes(url));
      if (error instanceof HttpErrorResponse && error.status === 401 && !isCredentialRequest) {
        auth.clearSession();
      }
      return throwError(() => error);
    }),
  );
};
