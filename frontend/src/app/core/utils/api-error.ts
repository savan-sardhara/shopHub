import { HttpErrorResponse } from '@angular/common/http';

export const apiErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { error?: { message?: string } } | null;
    return body?.error?.message || fallback;
  }
  return fallback;
};
