import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, resource, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, finalize } from 'rxjs';
import { Category } from '../../../core/models/catalog.models';
import {
  SellerProductDetail,
  SellerProductPayload,
} from '../../../core/models/seller-product.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { CatalogService } from '../../catalog/catalog.service';
import { SellerProductsService } from './seller-products.service';

interface ProductImageDraft {
  storageKey: string;
  url: string;
  alt: string;
}

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

const compareAtPriceValidator = (control: AbstractControl): ValidationErrors | null => {
  const compareAt = control.get('compareAt')?.value;
  const price = control.get('price')?.value;
  if (compareAt === null || compareAt === undefined || compareAt === '') {
    return null;
  }
  return Number(compareAt) <= Number(price) ? { compareAtPrice: true } : null;
};

const attributesToText = (attributes: Record<string, string>): string =>
  Object.entries(attributes)
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)
    .join('\n');

const textToAttributes = (text: string): Record<string, string> => {
  const attributes: Record<string, string> = {};

  for (const line of text.split('\n')) {
    const separator = line.indexOf(':');
    if (separator <= 0) {
      continue;
    }
    const key = line
      .slice(0, separator)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    const value = line
      .slice(separator + 1)
      .trim()
      .slice(0, 160);
    if (key && value) {
      attributes[key] = value;
    }
  }

  return attributes;
};

@Component({
  selector: 'app-seller-product-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './seller-product-form.html',
})
export class SellerProductFormPage {
  private readonly productsService = inject(SellerProductsService);
  private readonly catalog = inject(CatalogService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly productId = this.route.snapshot.paramMap.get('id');
  protected readonly editing = this.productId !== null;
  protected readonly maxImages = MAX_IMAGES;
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly dragging = signal(false);
  protected readonly uploadProgress = signal<{ done: number; total: number } | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');
  protected readonly images = signal<ProductImageDraft[]>([]);

  protected readonly form = this.fb.nonNullable.group(
    {
      title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(240)]],
      brand: ['', [Validators.required, Validators.maxLength(160)]],
      categoryId: ['', [Validators.required]],
      description: [
        '',
        [Validators.required, Validators.minLength(10), Validators.maxLength(5000)],
      ],
      details: [''],
      price: [0, [Validators.required, Validators.min(1), Validators.max(1000000)]],
      compareAt: [null as number | null, [Validators.min(1), Validators.max(1000000)]],
      stockQuantity: [0, [Validators.required, Validators.min(0), Validators.max(1000000)]],
      status: ['draft' as 'draft' | 'active', [Validators.required]],
    },
    { validators: compareAtPriceValidator },
  );

  protected readonly categories = resource({
    loader: () => firstValueFrom(this.catalog.getCategories()),
    defaultValue: [] as Category[],
  });

  protected readonly product = resource({
    loader: () =>
      this.productId
        ? firstValueFrom(this.productsService.get(this.productId))
        : Promise.resolve(null as SellerProductDetail | null),
    defaultValue: null as SellerProductDetail | null,
  });

  constructor() {
    inject(Title).setTitle(
      this.editing ? 'Edit product · ShopHub Seller' : 'New product · ShopHub Seller',
    );

    effect(() => {
      const product = this.product.value();
      if (!product || !this.form.pristine) {
        return;
      }

      this.form.patchValue({
        title: product.title,
        brand: product.brand,
        categoryId: product.category.id,
        description: product.description,
        details: attributesToText(product.attributes),
        price: product.pricePaise / 100,
        compareAt: product.compareAtPricePaise === null ? null : product.compareAtPricePaise / 100,
        stockQuantity: product.stockQuantity,
        status: product.status === 'active' ? 'active' : 'draft',
      });
      this.images.set(
        product.images.map((image) => ({
          storageKey: image.storageKey,
          url: image.url,
          alt: image.alt,
        })),
      );
      this.form.markAsPristine();
    });
  }

  protected onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    void this.uploadFiles(files);
  }

  protected onDragOver(event: DragEvent): void {
    if (this.uploading() || this.images().length >= MAX_IMAGES) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    const current = event.currentTarget as HTMLElement;
    const next = event.relatedTarget;
    if (next instanceof Node && current.contains(next)) {
      return;
    }
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.uploading() || this.images().length >= MAX_IMAGES) {
      return;
    }
    void this.uploadFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  protected setCover(index: number): void {
    if (index <= 0) {
      return;
    }
    this.images.update((images) => {
      const next = [...images];
      const [cover] = next.splice(index, 1);
      return [cover, ...next];
    });
    this.message.set('Cover photo updated. Save the product to apply it to the shop.');
  }

  protected removeImage(index: number): void {
    this.images.update((images) => images.filter((_, position) => position !== index));
  }

  protected save(): void {
    if (this.uploading()) {
      return;
    }

    this.form.markAllAsTouched();
    this.message.set('');
    this.errorMessage.set('');

    if (this.product.value()?.status === 'archived') {
      this.errorMessage.set('Archived products cannot be edited.');
      return;
    }

    if (this.form.invalid) {
      this.errorMessage.set('Check the highlighted fields before saving.');
      return;
    }
    if (this.images().length === 0) {
      this.errorMessage.set('Add at least one product image.');
      return;
    }

    const value = this.form.getRawValue();
    const payload: SellerProductPayload = {
      categoryId: value.categoryId,
      title: value.title.trim(),
      brand: value.brand.trim(),
      description: value.description.trim(),
      pricePaise: Math.round(value.price * 100),
      compareAtPricePaise:
        value.compareAt === null || value.compareAt === undefined
          ? null
          : Math.round(value.compareAt * 100),
      stockQuantity: Math.round(value.stockQuantity),
      status: value.status,
      attributes: textToAttributes(value.details),
      images: this.images().map((image) => ({
        storageKey: image.storageKey,
        alt: image.alt,
      })),
    };

    this.saving.set(true);
    const request =
      this.editing && this.productId
        ? this.productsService.update(this.productId, payload)
        : this.productsService.create(payload);

    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (product) => {
        this.form.markAsPristine();
        if (this.editing) {
          this.product.reload();
          this.message.set('Product saved.');
        } else {
          void this.router.navigate(['/seller/products'], {
            state: { sellerMessage: `${product.title} created.` },
          });
        }
      },
      error: (error: unknown) => {
        this.errorMessage.set(apiErrorMessage(error, 'We could not save this product.'));
      },
    });
  }

  private async uploadFiles(files: File[]): Promise<void> {
    if (files.length === 0 || this.uploading()) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');

    const remaining = MAX_IMAGES - this.images().length;
    if (remaining <= 0) {
      this.errorMessage.set(`You can add up to ${MAX_IMAGES} images.`);
      return;
    }

    const errors: string[] = [];
    if (files.length > remaining) {
      errors.push(`Only ${remaining} more image${remaining === 1 ? '' : 's'} can be added.`);
    }

    const accepted: File[] = [];
    for (const file of files.slice(0, remaining)) {
      if (!allowedImageTypes.has(file.type)) {
        errors.push(`${file.name}: use a JPG, PNG, WebP or AVIF image.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        errors.push(`${file.name}: the image is larger than 5 MB.`);
        continue;
      }
      accepted.push(file);
    }

    if (accepted.length === 0) {
      this.errorMessage.set(errors[0] || 'Choose at least one photo to upload.');
      return;
    }

    this.uploading.set(true);
    this.uploadProgress.set({ done: 0, total: accepted.length });

    try {
      for (const [index, file] of accepted.entries()) {
        try {
          const upload = await firstValueFrom(
            this.productsService.presignImage({
              filename: file.name,
              contentType: file.type,
              size: file.size,
            }),
          );
          await firstValueFrom(this.productsService.uploadImage(upload, file));
          this.images.update((images) => [
            ...images,
            {
              storageKey: upload.key,
              url: upload.publicUrl,
              alt: this.imageAlt(file),
            },
          ]);
        } catch (error) {
          errors.push(`${file.name}: ${this.uploadErrorMessage(error)}`);
        } finally {
          this.uploadProgress.set({ done: index + 1, total: accepted.length });
        }
      }
    } finally {
      this.uploading.set(false);
      this.uploadProgress.set(null);
      if (errors.length > 0) {
        this.errorMessage.set(errors.join(' '));
      }
    }
  }

  private imageAlt(file: File): string {
    const title = this.form.controls.title.value.trim();
    if (title) {
      return title;
    }
    return file.name.replace(/\.[^.]+$/, '') || 'Product image';
  }

  private uploadErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      return apiErrorMessage(error, 'We could not upload this image.');
    }
    return error instanceof Error ? error.message : 'We could not upload this image.';
  }
}
