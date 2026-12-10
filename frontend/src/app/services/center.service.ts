import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Center } from '../models/center/center.model';
import { API_BASE_URL } from './api-config';

@Injectable({ providedIn: 'root' })
export class CenterService {
  private readonly endpoint = `${API_BASE_URL}/centers`;

  constructor(private readonly http: HttpClient) {}

  search(query: string): Observable<Center[]> {
    const params = new HttpParams().set('q', query);
    return this.http
      .get<{ centers: Center[] }>(this.endpoint, { params })
      .pipe(map(response => response.centers));
  }
}
