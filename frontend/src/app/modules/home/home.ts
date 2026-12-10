import { Component, computed, inject, resource } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { HomeCategorySection, HomePromoTone } from '../../core/models/homepage.models';
import { ProductCard } from '../../shared/ui/product-card/product-card';
import { HomeService } from './home.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink, ProductCard],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly homeService = inject(HomeService);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  protected readonly homepage = resource({
    loader: () => firstValueFrom(this.homeService.getHomepage()),
  });

  protected readonly page = computed(() => this.homepage.value());
  protected readonly categoriesSection = computed(
    () =>
      this.page()?.sections.find((section) => section.type === 'categories') as
        HomeCategorySection | undefined,
  );
  protected readonly objectCount = computed(() =>
    (this.categoriesSection()?.categories ?? []).reduce(
      (total, category) => total + category.productCount,
      0,
    ),
  );
  protected readonly isLoading = computed(() => this.homepage.status() === 'loading');

  constructor() {
    this.title.setTitle('ShopHub — Objects for considered living');
    this.meta.updateTag({
      name: 'description',
      content:
        'Shop furniture, ceramics, textiles and small-batch objects from independent makers across India.',
    });
  }

  protected promoShell(tone: HomePromoTone): string {
    if (tone === 'forest') {
      return 'bg-forest text-canvas';
    }
    if (tone === 'surface') {
      return 'border border-hairline bg-surface text-forest';
    }
    return 'bg-citrus text-forest';
  }

  protected promoEyebrow(tone: HomePromoTone): string {
    return tone === 'forest'
      ? 'text-citrus'
      : tone === 'surface'
        ? 'text-terracotta'
        : 'text-forest/70';
  }

  protected promoBody(tone: HomePromoTone): string {
    return tone === 'forest' ? 'text-canvas/75' : 'text-forest/75';
  }

  protected promoButton(tone: HomePromoTone): string {
    return tone === 'forest' ? 'bg-canvas text-forest' : 'bg-forest text-white';
  }
}
