import { Category, ProductSummary } from './catalog.models';

export type HomePromoTone = 'forest' | 'citrus' | 'surface';
export type HomeSectionType = 'categories' | 'featured' | 'promo';

export interface HomeHeroConfig {
  eyebrow: string;
  title: string;
  description: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  imageKey: string | null;
  imageUrl: string | null;
}

export interface HomeSectionConfig {
  type: HomeSectionType;
  visible: boolean;
  eyebrow: string;
  title: string;
  description: string;
  limit?: number;
  ctaLabel?: string;
  ctaHref?: string;
  tone?: HomePromoTone;
}

export interface HomepageConfig {
  hero: HomeHeroConfig;
  sections: HomeSectionConfig[];
}

export interface AdminHomepage {
  config: HomepageConfig;
  updatedAt: string | null;
}

export interface HomeCategorySection {
  type: 'categories';
  eyebrow: string;
  title: string;
  description: string;
  categories: Category[];
}

export interface HomeFeaturedSection {
  type: 'featured';
  eyebrow: string;
  title: string;
  description: string;
  products: ProductSummary[];
}

export interface HomePromoSection {
  type: 'promo';
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  tone: HomePromoTone;
}

export type HomeSection = HomeCategorySection | HomeFeaturedSection | HomePromoSection;

export type PublicHomeHero = Omit<HomeHeroConfig, 'imageKey'>;

export interface Homepage {
  hero: PublicHomeHero;
  sections: HomeSection[];
}
