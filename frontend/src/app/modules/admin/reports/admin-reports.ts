import { DatePipe } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { PaginationMeta } from '../../../core/models/api.models';
import { ProductReport, ProductReportStatus } from '../../../core/models/report.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { ReportsService } from '../../reports/reports.service';

const emptyMeta: PaginationMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

const statusTabs: Array<{ label: string; value: ProductReportStatus | undefined }> = [
  { label: 'All', value: undefined },
  { label: 'Open', value: 'open' },
  { label: 'Reviewing', value: 'reviewing' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Dismissed', value: 'dismissed' },
];

@Component({
  selector: 'app-admin-reports',
  imports: [DatePipe, RouterLink],
  templateUrl: './admin-reports.html',
})
export class AdminReportsPage {
  private readonly reportsService = inject(ReportsService);

  protected readonly statusTabs = statusTabs;
  protected readonly status = signal<ProductReportStatus | undefined>(undefined);
  protected readonly page = signal(1);
  protected readonly updatingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  protected readonly filters = computed(() => ({
    status: this.status(),
    page: this.page(),
    limit: 20,
  }));

  protected readonly reports = resource({
    params: () => this.filters(),
    loader: ({ params }) => firstValueFrom(this.reportsService.listAdminReports(params)),
    defaultValue: { items: [] as ProductReport[], meta: emptyMeta },
  });

  protected readonly meta = computed(() => this.reports.value().meta);
  protected readonly isLoading = computed(() => this.reports.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Product reports · ShopHub Admin');
  }

  protected selectStatus(value: string): void {
    this.status.set(statusTabs.find((tab) => tab.value === value)?.value);
    this.page.set(1);
  }

  protected update(report: ProductReport, status: ProductReportStatus): void {
    this.message.set('');
    this.errorMessage.set('');
    this.updatingId.set(report.id);
    this.reportsService
      .updateReport(report.id, { status })
      .pipe(finalize(() => this.updatingId.set(null)))
      .subscribe({
        next: () => {
          this.reports.reload();
          this.message.set(`Report marked ${status}.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not update this report.'));
        },
      });
  }

  protected statusTone(status: ProductReportStatus): string {
    if (status === 'resolved') {
      return 'bg-forest/10 text-forest';
    }
    if (status === 'dismissed') {
      return 'bg-canvas text-muted';
    }
    if (status === 'reviewing') {
      return 'bg-citrus/60 text-forest';
    }
    return 'bg-terracotta/10 text-terracotta';
  }

  protected previousPage(): void {
    this.page.set(Math.max(1, this.page() - 1));
  }

  protected nextPage(): void {
    this.page.set(Math.min(this.meta().totalPages || 1, this.page() + 1));
  }
}
