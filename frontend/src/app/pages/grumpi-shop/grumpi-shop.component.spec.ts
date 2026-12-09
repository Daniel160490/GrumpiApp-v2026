import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { TranslateLoader, provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { ShopService } from '../../services/shop.service';
import { GrumpiShopComponent } from './grumpi-shop.component';

describe('GrumpiShopComponent', () => {
  let component: GrumpiShopComponent;
  let fixture: ComponentFixture<GrumpiShopComponent>;
  let shopService: jasmine.SpyObj<ShopService>;

  const item = {
    id: '1',
    name: 'Poción',
    description: 'Restaura vitalidad.',
    cost: 7,
    icon: '🧪',
    category: 'objetos' as const,
    color: '#e6f2ff'
  };
  const student = {
    id: 1,
    nombre: 'Ada',
    name: 'Ada',
    curso: 1,
    grade: 1,
    grumpidolares: 0,
    energias: {
      Agua: 0, Fuego: 0, Tierra: 0, Aire: 0, Rayo: 0,
      Luz: 0, Oscuridad: 0, Vida: 0, Normal: 0
    },
    medallas: [],
    objetos: [],
    rol_encargado: false
  };

  beforeEach(async () => {
    shopService = jasmine.createSpyObj<ShopService>('ShopService', ['getShop', 'purchaseItem']);
    shopService.getShop.and.returnValue(of({
      grumpidolares: 0,
      student,
      items: [item]
    }));
    shopService.purchaseItem.and.returnValue(of({
      item,
      grumpidolares: 0,
      student
    }));

    await TestBed.configureTestingModule({
      imports: [GrumpiShopComponent],
      providers: [
        { provide: ShopService, useValue: shopService },
        provideRouter([]),
        provideTranslateService({
          loader: {
            provide: TranslateLoader,
            useValue: { getTranslation: () => of({}) }
          }
        })
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(GrumpiShopComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the authenticated student balance and disables an unaffordable purchase', () => {
    expect(component.grumpidolares()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('0');
    const buyButton: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-buy');
    expect(buyButton.disabled).toBeTrue();
    expect(shopService.purchaseItem).not.toHaveBeenCalled();
  });

  it('uses the server purchase response to update the visible balance', () => {
    shopService.getShop.and.returnValue(of({ grumpidolares: 10, student, items: [item] }));
    shopService.purchaseItem.and.returnValue(of({
      item,
      grumpidolares: 3,
      student: { ...student, grumpidolares: 3 }
    }));
    component.loadShop();
    fixture.detectChanges();

    component.comprarItem(item);
    fixture.detectChanges();

    expect(shopService.purchaseItem).toHaveBeenCalledOnceWith('1');
    expect(component.grumpidolares()).toBe(3);
  });

  it('refreshes the authoritative balance after the server rejects an unaffordable purchase', () => {
    shopService.getShop.and.returnValues(
      of({ grumpidolares: 10, student, items: [item] }),
      of({ grumpidolares: 3, student: { ...student, grumpidolares: 3 }, items: [item] })
    );
    shopService.purchaseItem.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400 }))
    );
    component.loadShop();
    component.comprarItem(item);

    expect(component.grumpidolares()).toBe(3);
    expect(component.purchaseError()).toBe('SHOP.ERROR.INSUFFICIENT');
  });
});
