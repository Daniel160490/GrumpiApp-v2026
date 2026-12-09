import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ShopService } from './shop.service';

describe('ShopService', () => {
  let service: ShopService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ShopService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the shop using the authenticated API route', () => {
    service.getShop().subscribe();
    const request = http.expectOne('http://localhost:5000/api/shop');
    expect(request.request.method).toBe('GET');
    request.flush({ grumpidolares: 0, student: {}, items: [] });
  });

  it('sends only the item ID for purchases', () => {
    service.purchaseItem('1').subscribe();
    const request = http.expectOne('http://localhost:5000/api/shop/purchases');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ item_id: '1' });
    request.flush({ item: {}, grumpidolares: 0, student: {} });
  });
});
