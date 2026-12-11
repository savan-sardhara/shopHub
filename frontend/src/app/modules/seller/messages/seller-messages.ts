import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { SellerMessage } from '../../../core/models/identity.models';
import { apiErrorMessage } from '../../../core/utils/api-error';
import { SellerService } from '../seller.service';

@Component({
  selector: 'app-seller-messages',
  imports: [DatePipe],
  templateUrl: './seller-messages.html',
})
export class SellerMessagesPage {
  private readonly sellerService = inject(SellerService);

  protected readonly messages = resource({
    loader: () => firstValueFrom(this.sellerService.getMessages()),
    defaultValue: [] as SellerMessage[],
  });

  protected readonly messageBody = signal('');
  protected readonly sendingMessage = signal(false);
  protected readonly feedback = signal('');
  protected readonly errorMessage = signal('');

  constructor() {
    inject(Title).setTitle('Messages · ShopHub Seller');
  }

  protected sendMessage(): void {
    const body = this.messageBody().trim();
    if (body.length < 2) {
      this.errorMessage.set('Write a short message before sending it.');
      return;
    }

    this.feedback.set('');
    this.errorMessage.set('');
    this.sendingMessage.set(true);
    this.sellerService.sendMessage(body).subscribe({
      next: () => {
        this.sendingMessage.set(false);
        this.messageBody.set('');
        this.messages.reload();
        this.feedback.set('Message sent to the ShopHub team.');
      },
      error: (error: unknown) => {
        this.sendingMessage.set(false);
        this.errorMessage.set(apiErrorMessage(error, 'We could not send your message.'));
      },
    });
  }
}
