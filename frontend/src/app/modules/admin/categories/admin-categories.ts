import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { ADMIN_IMAGE_ACCEPT, droppedImage, validateAdminImage } from '../admin-image';
import { AdminCategory, AdminCategoryInput, AdminService } from '../admin.service';

const emptyNewCategory = () => ({
  name: '',
  slug: '',
  description: '',
  imageKey: null as string | null,
  imageUrl: null as string | null,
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
  protected readonly previews = signal<Record<string, string | null>>({});
  protected readonly newCategory = signal(emptyNewCategory());
  protected readonly creating = signal(false);
  protected readonly uploadingId = signal<string | null>(null);
  protected readonly newUploading = signal(false);
  protected readonly draggingId = signal<string | null>(null);
  protected readonly accept = ADMIN_IMAGE_ACCEPT;
  protected readonly savingId = signal<string | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');

  constructor() {
    inject(Title).setTitle('Categories · ShopHub Admin');
  }

  protected setNewText(field: 'name' | 'slug' | 'description', value: string): void {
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

  protected onNewImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.uploadNewImage(file);
    }
  }

  protected onCategoryImageSelected(category: AdminCategory, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.uploadCategoryImage(category, file);
    }
  }

  protected removeNewImage(): void {
    this.newCategory.update((current) => ({ ...current, imageKey: null, imageUrl: null }));
  }

  protected removeCategoryImage(category: AdminCategory): void {
    this.previews.update((current) => ({ ...current, [category.id]: null }));
    this.stage(category.id, { imageKey: null });
  }

  protected allowImageDrop(event: DragEvent, id: string): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    this.draggingId.set(id);
  }

  protected leaveImageDrop(event: DragEvent, id: string): void {
    if (event.currentTarget === event.target) {
      this.draggingId.update((current) => (current === id ? null : current));
    }
  }

  protected dropNewImage(event: DragEvent): void {
    event.preventDefault();
    this.draggingId.set(null);
    const file = droppedImage(event);
    if (file) {
      void this.uploadNewImage(file);
    }
  }

  protected dropCategoryImage(event: DragEvent, category: AdminCategory): void {
    event.preventDefault();
    this.draggingId.set(null);
    const file = droppedImage(event);
    if (file) {
      void this.uploadCategoryImage(category, file);
    }
  }

  protected createCategory(): void {
    const value = this.newCategory();
    if (value.name.trim().length < 2 || this.creating() || this.newUploading()) {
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
        imageKey: value.imageKey,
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

  protected stageText(id: string, field: 'name' | 'slug' | 'description', value: string): void {
    this.stage(id, { [field]: value });
  }

  protected stagePosition(id: string, value: string): void {
    const parsed = Number.parseInt(value, 10);
    this.stage(id, { position: Number.isFinite(parsed) ? Math.max(0, parsed) : 0 });
  }

  protected stageActive(id: string, value: boolean): void {
    this.stage(id, { isActive: value });
  }

  protected textValue(category: AdminCategory, field: 'name' | 'slug' | 'description'): string {
    const staged = this.staged()[category.id]?.[field];
    if (staged !== undefined) {
      return String(staged ?? '');
    }
    return category[field] ?? '';
  }

  protected imageUrl(category: AdminCategory): string | null {
    const previews = this.previews();
    if (category.id in previews) {
      return previews[category.id];
    }
    return category.imageUrl;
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
      imageKey: stage.imageKey !== undefined ? stage.imageKey : category.imageKey,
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
    this.previews.update((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  private async uploadNewImage(file: File): Promise<void> {
    if (this.newUploading()) {
      return;
    }
    const error = validateAdminImage(file);
    if (error) {
      this.errorMessage.set(error);
      return;
    }

    this.errorMessage.set('');
    this.newUploading.set(true);
    try {
      const upload = await this.upload(file);
      this.newCategory.update((current) => ({
        ...current,
        imageKey: upload.key,
        imageUrl: upload.publicUrl,
      }));
    } catch (uploadError) {
      this.errorMessage.set(this.uploadErrorMessage(uploadError));
    } finally {
      this.newUploading.set(false);
    }
  }

  private async uploadCategoryImage(category: AdminCategory, file: File): Promise<void> {
    if (this.uploadingId() === category.id) {
      return;
    }
    const error = validateAdminImage(file);
    if (error) {
      this.errorMessage.set(error);
      return;
    }

    this.errorMessage.set('');
    this.uploadingId.set(category.id);
    try {
      const upload = await this.upload(file);
      this.previews.update((current) => ({ ...current, [category.id]: upload.publicUrl }));
      this.stage(category.id, { imageKey: upload.key });
    } catch (uploadError) {
      this.errorMessage.set(this.uploadErrorMessage(uploadError));
    } finally {
      this.uploadingId.set(null);
    }
  }

  private async upload(file: File) {
    const presigned = await firstValueFrom(
      this.admin.presignCategoryImage({
        filename: file.name,
        contentType: file.type,
        size: file.size,
      }),
    );
    await firstValueFrom(this.admin.uploadImage(presigned, file));
    return presigned;
  }

  private uploadErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      return apiErrorMessage(error, 'We could not upload this image.');
    }
    return error instanceof Error ? error.message : 'We could not upload this image.';
  }

  private stage(id: string, patch: AdminCategoryInput): void {
    this.staged.update((current) => ({
      ...current,
      [id]: { ...current[id], ...patch },
    }));
    this.message.set('');
  }
}
