import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudentService } from './student.service';

describe('StudentService', () => {
  let service: StudentService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(StudentService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('filters students by course', () => {
    service.getStudents(4).subscribe(students => expect(students).toEqual([]));

    const request = http.expectOne(request =>
      request.url === 'http://localhost:5000/api/students/' &&
      request.params.get('curso') === '4'
    );
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('uses the rotation and duty history endpoints', () => {
    const scope = { teacher_id: 7, center_id: 2 };
    service.getRotationStatus(3, scope).subscribe();
    const status = http.expectOne(request => request.url === 'http://localhost:5000/api/admin/encargados/rotacion'
      && request.params.get('curso') === '3');
    expect(status.request.method).toBe('GET');
    status.flush({});
    expect(status.request.params.get('teacher_id')).toBe('7');
    expect(status.request.params.get('center_id')).toBe('2');
    service.rotateDuties(3, scope).subscribe();
    const rotate = http.expectOne('http://localhost:5000/api/admin/encargados/rotacion');
    expect(rotate.request.method).toBe('POST');
    expect(rotate.request.body).toEqual({ curso: 3, ...scope });
    rotate.flush({});
    service.getDutyHistory(12).subscribe(history => expect(history).toEqual([]));
    const history = http.expectOne('http://localhost:5000/api/admin/students/12/encargados/historial');
    expect(history.request.method).toBe('GET');
    history.flush({ historial: [] });
  });

  it('loads a student by id and patches their data', () => {
    service.getStudent(12).subscribe();
    const getRequest = http.expectOne('http://localhost:5000/api/students/12');
    expect(getRequest.request.method).toBe('GET');
    getRequest.flush({});

    service.updateStudent(12, { grumpidolares: 25 }).subscribe();
    const patchRequest = http.expectOne('http://localhost:5000/api/students/12');
    expect(patchRequest.request.method).toBe('PATCH');
    expect(patchRequest.request.body).toEqual({ grumpidolares: 25 });
    patchRequest.flush({ message: 'ok', student: {} });
  });

  it('saves the student avatar through its dedicated endpoint', () => {
    service.updateAvatar(12, 4).subscribe();
    const request = http.expectOne('http://localhost:5000/api/students/12/avatar');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ avatar_id: 4 });
    request.flush({ student: { id: 12, avatar_id: 4 } });
  });

  it('uses the administration API for student writes and Grumpi ownership', () => {
    const write = {
      nombre: 'Ada',
      curso: 2,
      grumpidolares: 15,
      energias: {
        Agua: 0,
        Fuego: 0,
        Tierra: 0,
        Aire: 0,
        Rayo: 0,
        Luz: 0,
        Oscuridad: 0,
        Vida: 0,
        Normal: 0
      },
      medallas: [],
      rol_encargado: false,
      center_id: 7
    };

    service.createAdminStudent(write).subscribe();
    const createRequest = http.expectOne('http://localhost:5000/api/admin/students');
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual(write);
    createRequest.flush({ student: {} });

    service.updateAdminStudent(12, write).subscribe();
    const updateRequest = http.expectOne('http://localhost:5000/api/admin/students/12');
    expect(updateRequest.request.method).toBe('PUT');
    updateRequest.flush({ student: {} });

    service.assignStudentGrumpi(12, '001').subscribe();
    const assignRequest = http.expectOne(
      'http://localhost:5000/api/admin/students/12/grumpis'
    );
    expect(assignRequest.request.method).toBe('POST');
    expect(assignRequest.request.body).toEqual({ n_grumpidex: '001' });
    assignRequest.flush({ grumpi: {} });

    service.setStudentPin(12, '0421').subscribe();
    const pinRequest = http.expectOne('http://localhost:5000/api/admin/students/12/pin');
    expect(pinRequest.request.method).toBe('PUT');
    expect(pinRequest.request.body).toEqual({ pin: '0421' });
    pinRequest.flush(null);

    service.getStudentGrumpis(12).subscribe(grumpis => expect(grumpis).toEqual([]));
    const collectionRequest = http.expectOne(
      'http://localhost:5000/api/admin/students/12/grumpis'
    );
    expect(collectionRequest.request.method).toBe('GET');
    collectionRequest.flush({ grumpis: [] });

    service.evolveStudentGrumpi(12, 38, 'E1').subscribe();
    const evolutionRequest = http.expectOne(
      'http://localhost:5000/api/admin/students/12/grumpis/38/evolve'
    );
    expect(evolutionRequest.request.method).toBe('POST');
    expect(evolutionRequest.request.body).toEqual({ target_n_grumpidex: 'E1' });
    evolutionRequest.flush({ grumpi: {} });
  });

  it('uses the scoped student endpoint for profile Grumpis and admin endpoints for adjustments', () => {
    service.getStudentProfileGrumpis(12).subscribe(grumpis =>
      expect(grumpis).toEqual([])
    );
    const ownCollection = http.expectOne(
      'http://localhost:5000/api/students/12/grumpis'
    );
    expect(ownCollection.request.method).toBe('GET');
    ownCollection.flush({ grumpis: [] });

    service.adjustAdminStudent(12, {
      grumpidolares_delta: -3,
      energias_delta: { Agua: 2 }
    }).subscribe();
    const adjustment = http.expectOne(
      'http://localhost:5000/api/admin/students/12/adjustments'
    );
    expect(adjustment.request.method).toBe('POST');
    expect(adjustment.request.body).toEqual({
      grumpidolares_delta: -3,
      energias_delta: { Agua: 2 }
    });
    adjustment.flush({ student: {} });

    service.patchAdminStudent(12, { objetos: [] }).subscribe();
    const inventory = http.expectOne('http://localhost:5000/api/admin/students/12');
    expect(inventory.request.method).toBe('PATCH');
    expect(inventory.request.body).toEqual({ objetos: [] });
    inventory.flush({ student: {} });

    service.removeStudentGrumpi(12, 38).subscribe();
    const removal = http.expectOne(
      'http://localhost:5000/api/admin/students/12/grumpis/38'
    );
    expect(removal.request.method).toBe('DELETE');
    removal.flush(null);
  });

  it('loads the object catalog and assigns selected objects', () => {
    service.getObjects().subscribe(objects => expect(objects).toEqual([]));
    const catalog = http.expectOne('http://localhost:5000/api/objects');
    expect(catalog.request.method).toBe('GET');
    catalog.flush({ objects: [] });

    service.assignStudentObjects(12, ['1', '2']).subscribe();
    const assignment = http.expectOne(
      'http://localhost:5000/api/admin/students/12/objects'
    );
    expect(assignment.request.method).toBe('POST');
    expect(assignment.request.body).toEqual({ item_ids: ['1', '2'] });
    assignment.flush({ student: {} });
  });

  it('loads the caretaker catalog and assigns or clears a role', () => {
    service.getEncargados().subscribe(roles => expect(roles.length).toBe(1));
    const catalog = http.expectOne('http://localhost:5000/api/admin/encargados');
    expect(catalog.request.method).toBe('GET');
    catalog.flush({ encargados: [{ tipo: 'erudito', nombre: 'Erudito', descripcion: 'Ordena', imagen: 'assets/encargados/rol.jpg' }] });

    for (const tipo of ['erudito', null]) {
      service.assignStudentEncargado(12, tipo).subscribe();
      const request = http.expectOne('http://localhost:5000/api/admin/students/12/encargado');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ tipo });
      request.flush({ student: {} });
    }
  });
});
