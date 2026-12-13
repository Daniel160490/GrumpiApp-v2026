import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ImageFallbackDirective } from './image-fallback.directive';
import { InventoryViewItem } from './inventory-items';

@Component({
  selector: 'app-inventory-list',
  standalone: true,
  imports: [CommonModule, TranslateModule, ImageFallbackDirective],
  template: `
    <ul class="inventory">
      <li *ngFor="let item of items">
        <img *ngIf="item.imagePath; else icon" [src]="item.imagePath" alt="" appImageFallback>
        <ng-template #icon><span class="icon" aria-hidden="true">{{ item.icono || '🎁' }}</span></ng-template>
        <div class="details">
          <strong>{{ item.nombre || ('BAG.UNKNOWN_ITEM' | translate) }}</strong>
          <span *ngIf="item.descripcion">{{ item.descripcion }}</span>
        </div>
        <span *ngIf="item.cantidad !== null" class="quantity"
              [attr.aria-label]="'BAG.QUANTITY' | translate: { count: item.cantidad }">×{{ item.cantidad }}</span>
      </li>
    </ul>
  `,
  styles: [`
    .inventory { display: grid; gap: 10px; list-style: none; padding: 0; margin: 0; }
    li { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 16px;
      background: var(--surface-muted, #f7f9fc); color: var(--text-main); }
    img, .icon { width: 52px; height: 52px; flex: 0 0 52px; object-fit: contain; }
    .icon { display: grid; place-items: center; font-size: 2rem; }
    .details { display: grid; gap: 4px; min-width: 0; flex: 1; overflow-wrap: anywhere; }
    .details span { color: var(--text-muted); font-size: .9rem; }
    .quantity { color: var(--info-text, #1d4ed8); background: var(--info-surface, #dbeafe);
      border-radius: 20px; padding: 5px 10px; font-weight: 700; }
  `]
})
export class InventoryListComponent {
  @Input({ required: true }) items: InventoryViewItem[] = [];
}
