import { Injectable, signal } from '@angular/core';

export interface HomeHero {
  eyebrow: string;
  title: string;
  description: string;
}

@Injectable({ providedIn: 'root' })
export class HomeService {
  private readonly heroState = signal<HomeHero>({
    eyebrow: 'New season · Edition 01',
    title: 'Objects for the considered home.',
    description:
      'Discover furniture, ceramics, textiles and small-batch objects from independent makers across India — chosen for how they live, not just how they look.',
  });

  readonly hero = this.heroState.asReadonly();
}
