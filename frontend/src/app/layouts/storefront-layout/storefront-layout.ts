import { afterNextRender, Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-storefront-layout',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './storefront-layout.html',
  styleUrl: './storefront-layout.css',
})
export class StorefrontLayout {
  private readonly auth = inject(AuthService);
  private readonly hydrated = signal(false);

  protected readonly year = new Date().getFullYear();
  protected readonly user = computed(() => (this.hydrated() ? this.auth.user() : null));

  constructor() {
    afterNextRender(() => this.hydrated.set(true));
  }
}
