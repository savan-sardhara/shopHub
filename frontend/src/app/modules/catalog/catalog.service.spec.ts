import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CatalogService } from './catalog.service';

describe('CatalogService', () => {
  let service: CatalogService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CatalogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('maps categories from the catalog API', async () => {
    const promise = firstValueFrom(service.getCategories());

    const request = http.expectOne('http://localhost:3000/api/v1/categories');
    request.flush({
      success: true,
      data: [
        {
          id: 'category-1',
          parentId: null,
          name: 'Lighting',
          slug: 'lighting',
          description: 'Warm light.',
          imageUrl: 'http://localhost:9000/shop-hub/categories/seed/lighting.svg',
          position: 40,
          productCount: 5,
        },
      ],
    });

    await expect(promise).resolves.toEqual([
      expect.objectContaining({ slug: 'lighting', productCount: 5 }),
    ]);
  });

  it('sends catalog filters and returns pagination meta', async () => {
    const promise = firstValueFrom(
      service.listProducts({
        category: 'lighting',
        q: 'lamp',
        minPrice: 1000,
        maxPrice: 9000,
        featured: true,
        sort: 'price_desc',
        page: 2,
        limit: 12,
      }),
    );

    const request = http.expectOne(
      (candidate) =>
        candidate.url === 'http://localhost:3000/api/v1/products' && candidate.method === 'GET',
    );
    expect(request.request.params.get('category')).toBe('lighting');
    expect(request.request.params.get('q')).toBe('lamp');
    expect(request.request.params.get('min_price')).toBe('1000');
    expect(request.request.params.get('max_price')).toBe('9000');
    expect(request.request.params.get('featured')).toBe('true');
    expect(request.request.params.get('sort')).toBe('price_desc');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('12');

    request.flush({
      success: true,
      data: [],
      meta: { page: 2, limit: 12, total: 5, totalPages: 1 },
    });

    await expect(promise).resolves.toEqual({
      items: [],
      meta: { page: 2, limit: 12, total: 5, totalPages: 1 },
    });
  });
});
