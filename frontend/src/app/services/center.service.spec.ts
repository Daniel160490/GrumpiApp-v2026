import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { CenterService } from './center.service';

describe('CenterService', () => {
  let service: CenterService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(CenterService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searches public centers with the query parameter', () => {
    service.search('alcala').subscribe(centers => {
      expect(centers).toEqual([]);
    });

    const request = http.expectOne(request =>
      request.url === 'http://localhost:5000/api/centers'
      && request.params.get('q') === 'alcala'
    );
    expect(request.request.method).toBe('GET');
    request.flush({ centers: [] });
  });
});
