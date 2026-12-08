import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'price' })
export class PricePipe implements PipeTransform {
  private readonly formatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  transform(paise: number | null | undefined): string {
    if (paise === null || paise === undefined || !Number.isFinite(paise)) {
      return '';
    }
    return this.formatter.format(paise / 100);
  }
}
