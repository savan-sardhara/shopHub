import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-storefront-layout',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './storefront-layout.html',
  styleUrl: './storefront-layout.css',
})
export class StorefrontLayout {
  protected readonly year = new Date().getFullYear();
}
