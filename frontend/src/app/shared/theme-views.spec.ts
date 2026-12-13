import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { GrumpidolaresComponent } from '../pages/guia/components/grumpidolares/grumpidolares.component';
import { GrumpiLegendComponent } from '../pages/guia/components/grumpi-legend/grumpi-legend.component';
import { EnergiesComponent } from '../pages/guia/components/energies/energies.component';
import { GrumpiShopComponent } from '../pages/grumpi-shop/grumpi-shop.component';
import { ShopService } from '../services/shop.service';
import { expectDarkContrast } from './theme-contrast-testing';

describe('Dark theme views', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GrumpidolaresComponent, GrumpiLegendComponent, EnergiesComponent, GrumpiShopComponent],
      providers: [
        provideRouter([]), provideTranslateService(),
        { provide: ShopService, useValue: { getShop: () => of({
          grumpidolares: 10,
          items: [{ id: '1', name: 'Poción', description: 'Un objeto', cost: 7,
            icon: '', category: 'objetos', color: '#e6f2ff' }]
        }) } }
      ]
    });
  });

  it('keeps guide descriptions and tables readable', () => {
    const fixture = TestBed.createComponent(GrumpidolaresComponent);
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.coin-display p', '.info-block h3', '.info-block li', 'th', 'td'
    ]);
  });

  it('keeps the card legend and its labels readable', () => {
    const fixture = TestBed.createComponent(GrumpiLegendComponent);
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.card-title', '.card-body', '.health-badge', '.description-box p', '.pointer'
    ]);
  });

  it('keeps energy instructions and tables readable', () => {
    const fixture = TestBed.createComponent(EnergiesComponent);
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, ['.content-card h1', '.task-item', 'th', 'td']);
  });

  it('keeps shop products and purchase controls readable', () => {
    const fixture = TestBed.createComponent(GrumpiShopComponent);
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, [
      '.wallet-label', '.wallet-amount', '.category-nav .active',
      '.product-name', '.product-desc', '.btn-buy'
    ]);
  });
});
