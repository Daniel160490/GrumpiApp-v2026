import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Grumpi } from '../models/grumpi/grumpi.model';
import { API_BASE_URL } from './api-config';

@Injectable({ providedIn: 'root' })
export class GrumpiService {
  private readonly endpoint = `${API_BASE_URL}/grumpis/`;

  constructor(private readonly http: HttpClient) {}

  getGrumpis(): Observable<Grumpi[]> {
    return this.http.get<Grumpi[]>(this.endpoint);
  }
}
