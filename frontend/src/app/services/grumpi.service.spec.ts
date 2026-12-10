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
    const catalog = [
      {
        id: 1,
        trainer_id: 0,
        nombre: 'Bugi',
        PS: 100,
        n_grumpidex: '001',
        clase: 'basico',
        tipo: 'Vida',
        img_general: 'assets/grumpis/general/001.1.png',
        img_conseguir: 'assets/grumpis/howToGetGrumpis/_001._1.jpg',
        descripcion: null,
        Ciclo1: null,
        Ciclo2: null,
        Ciclo3: null,
        ataques: []
      }
    ];
    service.getGrumpis().subscribe(grumpis => expect(grumpis).toEqual(catalog));

    const request = http.expectOne('http://localhost:5000/api/grumpis');
    expect(request.request.method).toBe('GET');
    request.flush(catalog);
  });
});
