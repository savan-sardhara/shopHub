import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PricePipe } from '../../../shared/ui/price.pipe';
import { AdminDashboardRange, AdminService } from '../admin.service';

const ranges: Array<{ label: string; value: AdminDashboardRange }> = [
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '90 days', value: 90 },
];

@Component({
  selector: 'app-admin-dashboard',
  imports: [DatePipe, PricePipe, RouterLink],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.css',
})
export class AdminDashboardPage {
  private readonly admin = inject(AdminService);

  protected readonly ranges = ranges;
  protected readonly days = signal<AdminDashboardRange>(30);
  protected readonly dashboard = resource({
    params: () => this.days(),
    loader: ({ params }) => firstValueFrom(this.admin.getDashboard(params)),
  });
  protected readonly data = computed(() => this.dashboard.value());
  protected readonly isLoading = computed(() => this.dashboard.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Marketplace overview · ShopHub Admin');
  }

  protected selectRange(days: AdminDashboardRange): void {
    this.days.set(days);
  }

  protected maxFor(metric: 'pageViews' | 'gmvPaise' | 'orders'): number {
    const series = this.data()?.series ?? [];
    return Math.max(1, ...series.map((point) => point[metric]));
  }

  protected barHeight(value: number, max: number): number {
    return max > 0 ? Math.max(value > 0 ? 3 : 0, Math.round((value / max) * 100)) : 0;
  }
}
