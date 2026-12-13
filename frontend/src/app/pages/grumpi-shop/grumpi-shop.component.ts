import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ItemTienda } from '../../models/itemTienda/itemTienda.model';
import { ShopService } from '../../services/shop.service';
import { getObjectImagePath } from '../../shared/image-assets';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

type ShopCategory = ItemTienda['category'] | 'todos';

@Component({
  selector: 'app-grumpi-shop',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent],
  templateUrl: './grumpi-shop.component.html',
  styleUrls: ['./grumpi-shop.component.scss']
})
export class GrumpiShopComponent implements OnInit {
  readonly grumpidolares = signal<number | null>(null);
  readonly items = signal<ItemTienda[]>([]);
  readonly categoriaSeleccionada = signal<ShopCategory>('todos');
  readonly isLoading = signal(false);
  readonly isPurchasing = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly purchaseError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly filteredItems = computed(() => {
    const category = this.categoriaSeleccionada();
    return this.items().filter(item => category === 'todos' || item.category === category);
  });
  readonly categories = computed(() => [
    { value: 'todos' as const, label: 'SHOP.ALL' },
    ...Array.from(new Set(this.items().map(item => item.category))).map(category => ({
      value: category,
      label: this.categoryTranslation(category)
    }))
  ]);

  constructor(private readonly shopService: ShopService) {}

  ngOnInit(): void {
    this.loadShop();
  }

  loadShop(): void {
    this.isLoading.set(true);
    this.grumpidolares.set(null);
    this.items.set([]);
    this.loadError.set(null);
    this.purchaseError.set(null);
    this.successMessage.set(null);
    this.shopService.getShop().subscribe({
      next: shop => {
        if (!Number.isSafeInteger(shop.grumpidolares) || shop.grumpidolares < 0) {
          this.loadError.set('SHOP.ERROR.INVALID_BALANCE');
          this.isLoading.set(false);
          return;
        }
        if (!Array.isArray(shop.items) || !shop.items.every(item =>
          typeof item.id === 'string'
          && typeof item.name === 'string'
          && typeof item.description === 'string'
          && Number.isSafeInteger(item.cost)
          && item.cost >= 0
        )) {
          this.loadError.set('SHOP.ERROR.INVALID_CATALOG');
          this.isLoading.set(false);
          return;
        }
        this.grumpidolares.set(shop.grumpidolares);
        this.items.set(shop.items);
        this.isLoading.set(false);
      },
      error: error => {
        this.loadError.set(this.getErrorMessage(error, 'SHOP.ERROR.LOAD'));
        this.isLoading.set(false);
      }
    });
  }

  cambiarCategoria(category: ShopCategory): void {
    this.categoriaSeleccionada.set(category);
  }

  getItemImagePath(item: ItemTienda): string | null {
    return getObjectImagePath({ id: item.id, nombre: item.name });
  }

  canAfford(item: ItemTienda): boolean {
    const balance = this.grumpidolares();
    return balance !== null && balance >= item.cost;
  }

  private categoryTranslation(category: ItemTienda['category']): string {
    const labels: Record<ItemTienda['category'], string> = {
      objetos: 'SHOP.OBJECTS',
      grumpis: 'SHOP.GRUMPIS',
      mejoras: 'SHOP.UPGRADES'
    };
    return labels[category];
  }

  comprarItem(item: ItemTienda): void {
    if (this.isPurchasing() || !this.canAfford(item)) {
      return;
    }

    this.isPurchasing.set(true);
    this.purchaseError.set(null);
    this.successMessage.set(null);
    this.shopService.purchaseItem(item.id).subscribe({
      next: response => {
        if (!Number.isSafeInteger(response.grumpidolares) || response.grumpidolares < 0) {
          this.grumpidolares.set(null);
          this.loadError.set('SHOP.ERROR.INVALID_BALANCE');
          this.isPurchasing.set(false);
          return;
        }
        this.grumpidolares.set(response.grumpidolares);
        this.successMessage.set('SHOP.SUCCESS');
        this.isPurchasing.set(false);
      },
      error: error => {
        const message = this.getErrorMessage(error, 'SHOP.ERROR.PURCHASE');
        this.isPurchasing.set(false);
        this.loadShop();
        this.purchaseError.set(message);
      }
    });
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) {
        return 'SHOP.ERROR.INSUFFICIENT';
      }
      if (error.status === 401 || error.status === 403) {
        return 'SHOP.ERROR.SESSION';
      }
      if (error.status === 0) {
        return 'SHOP.ERROR.CONNECTION';
      }
    }
    return fallback;
  }
}
