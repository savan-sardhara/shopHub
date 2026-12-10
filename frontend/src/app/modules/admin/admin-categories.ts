import { Component, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/utils/api-error';
import { AdminCategory, AdminCategoryInput, AdminService } from './admin.service';

type CategoryTextField = 'name' | 'slug' | 'description' | 'imageUrl';

const emptyNewCategory = () => ({
  name: '',
  slug: '',
  description: '',
  imageUrl: '',
  position: 0,
  isActive: true,
});

@Component({
  selector: 'app-admin-categories',
  imports: [RouterLink],
  templateUrl: './admin-categories.html',
})
export class AdminCategoriesPage {
  private readonly admin = inject(AdminService);

  protected readonly categories = resource({
    loader: () => firstValueFrom(this.admin.listCategories()),
    defaultValue: [] as AdminCategory[],
  });
  protected readonly staged = signal<Record<string, AdminCategoryInput>>({});
  protected readonly newCategory = signal(emptyNewCategory());
  protected readonly creating = signal(false);
  protected readonly savingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  constructor() {
    inject(Title).setTitle('Categories · ShopHub Admin');
  }

  protected setNewText(field: 'name' | 'slug' | 'description' | 'imageUrl', value: string): void {
    this.newCategory.update((current) => ({ ...current, [field]: value }));
  }

  protected setNewPosition(value: string): void {
    const parsed = Number.parseInt(value, 10);
    this.newCategory.update((current) => ({
      ...current,
      position: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
    }));
  }

  protected setNewActive(value: boolean): void {
    this.newCategory.update((current) => ({ ...current, isActive: value }));
  }

  protected createCategory(): void {
    const value = this.newCategory();
    if (value.name.trim().length < 2 || this.creating()) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.creating.set(true);
    this.admin
      .createCategory({
        name: value.name.trim(),
        slug: value.slug.trim() || undefined,
        description: value.description.trim() || null,
        imageUrl: value.imageUrl.trim() || null,
        position: value.position,
        isActive: value.isActive,
      })
      .pipe(finalize(() => this.creating.set(false)))
      .subscribe({
        next: (category) => {
          this.newCategory.set(emptyNewCategory());
          this.categories.reload();
          this.message.set(`${category.name} added.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not create this category.'));
        },
      });
  }

  protected stageText(id: string, field: CategoryTextField, value: string): void {
    this.stage(id, { [field]: value });
  }

  protected stagePosition(id: string, value: string): void {
    const parsed = Number.parseInt(value, 10);
    this.stage(id, { position: Number.isFinite(parsed) ? Math.max(0, parsed) : 0 });
  }

  protected stageActive(id: string, value: boolean): void {
    this.stage(id, { isActive: value });
  }

  protected textValue(category: AdminCategory, field: CategoryTextField): string {
    const staged = this.staged()[category.id]?.[field];
    if (staged !== undefined) {
      return String(staged ?? '');
    }
    return category[field] ?? '';
  }

  protected positionValue(category: AdminCategory): number {
    return this.staged()[category.id]?.position ?? category.position;
  }

  protected activeValue(category: AdminCategory): boolean {
    return this.staged()[category.id]?.isActive ?? category.isActive;
  }

  protected hasStage(category: AdminCategory): boolean {
    return this.staged()[category.id] !== undefined;
  }

  protected saveCategory(category: AdminCategory): void {
    const stage = this.staged()[category.id] || {};
    const payload: AdminCategoryInput = {
      name: stage.name ?? category.name,
      slug: stage.slug ?? category.slug,
      description: stage.description !== undefined ? stage.description : category.description,
      imageUrl: stage.imageUrl !== undefined ? stage.imageUrl : category.imageUrl,
      position: stage.position ?? category.position,
      isActive: stage.isActive ?? category.isActive,
    };

    this.message.set('');
    this.errorMessage.set('');
    this.savingId.set(category.id);
    this.admin
      .updateCategory(category.id, payload)
      .pipe(finalize(() => this.savingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.clearStage(category.id);
          this.categories.reload();
          this.message.set(`${updated.name} updated.`);
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not update this category.'));
        },
      });
  }

  protected clearStage(id: string): void {
    this.staged.update((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  private stage(id: string, patch: AdminCategoryInput): void {
    this.staged.update((current) => ({
      ...current,
      [id]: { ...current[id], ...patch },
    }));
    this.message.set('');
  }
}
