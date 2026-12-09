import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GrumpiService } from './grumpi.service';

describe('GrumpiService', () => {
  let service: GrumpiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(GrumpiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the Grumpidex from the backend API', () => {
    service.getGrumpis().subscribe(grumpis => expect(grumpis).toEqual([]));

    const request = http.expectOne('http://localhost:5000/api/grumpis/');
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });
});
