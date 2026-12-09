import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ItemTienda,
  ShopPurchaseResponse,
  ShopResponse
} from '../models/itemTienda/itemTienda.model';
import { API_BASE_URL } from './api-config';

@Injectable({ providedIn: 'root' })
export class ShopService {
  private readonly endpoint = `${API_BASE_URL}/shop`;

  constructor(private readonly http: HttpClient) {}

  getShop(): Observable<ShopResponse> {
    return this.http.get<ShopResponse>(this.endpoint);
  }

  purchaseItem(itemId: ItemTienda['id']): Observable<ShopPurchaseResponse> {
    return this.http.post<ShopPurchaseResponse>(
      `${this.endpoint}/purchases`,
      { item_id: itemId }
    );
  }
}
