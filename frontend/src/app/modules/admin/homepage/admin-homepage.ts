import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { finalize, firstValueFrom } from 'rxjs';
import {
  HomeHeroConfig,
  HomePromoTone,
  HomeSectionConfig,
  HomepageConfig,
} from '../../../core/models/homepage.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { ADMIN_IMAGE_ACCEPT, droppedImage, validateAdminImage } from '../admin-image';
import { AdminService } from '../admin.service';

type HeroTextField = Exclude<keyof HomeHeroConfig, 'imageKey' | 'imageUrl'>;
type SectionTextField = 'eyebrow' | 'title' | 'description' | 'ctaLabel' | 'ctaHref';

@Component({
  selector: 'app-admin-homepage',
  imports: [RouterLink],
  templateUrl: './admin-homepage.html',
})
export class AdminHomepagePage {
  private readonly admin = inject(AdminService);

  protected readonly draft = signal<HomepageConfig | null>(null);
  protected readonly saving = signal(false);
  protected readonly heroUploading = signal(false);
  protected readonly heroDragging = signal(false);
  protected readonly accept = ADMIN_IMAGE_ACCEPT;
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');
  protected readonly tones: Array<{ label: string; value: HomePromoTone }> = [
    { label: 'Citrus', value: 'citrus' },
    { label: 'Forest', value: 'forest' },
    { label: 'Paper', value: 'surface' },
  ];

  protected readonly homepage = resource({
    loader: async () => {
      const value = await firstValueFrom(this.admin.getHomepage());
      this.draft.set(this.clone(value.config));
      return value;
    },
  });

  protected readonly isLoading = computed(() => this.homepage.status() === 'loading');

  constructor() {
    inject(Title).setTitle('Storefront homepage · ShopHub Admin');
  }

  protected setHeroText(field: HeroTextField, value: string): void {
    this.draft.update((config) =>
      config ? { ...config, hero: { ...config.hero, [field]: value } } : config,
    );
    this.message.set('');
  }

  protected onHeroImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.uploadHeroImage(file);
    }
  }

  protected removeHeroImage(): void {
    this.draft.update((config) =>
      config ? { ...config, hero: { ...config.hero, imageKey: null, imageUrl: null } } : config,
    );
    this.message.set('');
  }

  protected allowHeroDrop(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    this.heroDragging.set(true);
  }

  protected leaveHeroDrop(event: DragEvent): void {
    if (event.currentTarget === event.target) {
      this.heroDragging.set(false);
    }
  }

  protected dropHeroImage(event: DragEvent): void {
    event.preventDefault();
    this.heroDragging.set(false);
    const file = droppedImage(event);
    if (file) {
      void this.uploadHeroImage(file);
    }
  }

  protected setSectionText(index: number, field: SectionTextField, value: string): void {
    this.updateSection(index, { [field]: value });
  }

  protected setSectionLimit(index: number, value: string): void {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) {
      return;
    }
    this.updateSection(index, { limit: Math.min(24, Math.max(1, parsed)) });
  }

  protected setSectionTone(index: number, value: string): void {
    this.updateSection(index, { tone: value as HomePromoTone });
  }

  protected toggleSection(index: number): void {
    const section = this.draft()?.sections[index];
    if (!section) {
      return;
    }
    this.updateSection(index, { visible: !section.visible });
  }

  protected moveSection(index: number, delta: number): void {
    this.draft.update((config) => {
      if (!config) {
        return config;
      }
      const target = index + delta;
      if (target < 0 || target >= config.sections.length) {
        return config;
      }
      const sections = [...config.sections];
      [sections[index], sections[target]] = [sections[target], sections[index]];
      return { ...config, sections };
    });
    this.message.set('');
  }

  protected save(): void {
    const config = this.draft();
    if (!config || this.saving()) {
      return;
    }

    this.message.set('');
    this.errorMessage.set('');
    this.saving.set(true);
    this.admin
      .updateHomepage(config)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (homepage) => {
          this.draft.set(this.clone(homepage.config));
          this.message.set('Storefront homepage updated.');
        },
        error: (error: unknown) => {
          this.errorMessage.set(apiErrorMessage(error, 'We could not save the homepage.'));
        },
      });
  }

  protected reset(): void {
    const config = this.homepage.value()?.config;
    if (config) {
      this.draft.set(this.clone(config));
      this.message.set('');
      this.errorMessage.set('');
    }
  }

  private async uploadHeroImage(file: File): Promise<void> {
    if (this.heroUploading()) {
      return;
    }
    const error = validateAdminImage(file);
    if (error) {
      this.errorMessage.set(error);
      return;
    }

    this.errorMessage.set('');
    this.heroUploading.set(true);
    try {
      const presigned = await firstValueFrom(
        this.admin.presignHomepageImage({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      );
      await firstValueFrom(this.admin.uploadImage(presigned, file));
      this.draft.update((config) =>
        config
          ? {
              ...config,
              hero: { ...config.hero, imageKey: presigned.key, imageUrl: presigned.publicUrl },
            }
          : config,
      );
      this.message.set('');
    } catch (uploadError) {
      if (uploadError instanceof HttpErrorResponse) {
        this.errorMessage.set(apiErrorMessage(uploadError, 'We could not upload this image.'));
      } else {
        this.errorMessage.set(
          uploadError instanceof Error ? uploadError.message : 'We could not upload this image.',
        );
      }
    } finally {
      this.heroUploading.set(false);
    }
  }

  private updateSection(index: number, patch: Partial<HomeSectionConfig>): void {
    this.draft.update((config) => {
      if (!config) {
        return config;
      }
      const sections = config.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, ...patch } : section,
      );
      return { ...config, sections };
    });
    this.message.set('');
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}
