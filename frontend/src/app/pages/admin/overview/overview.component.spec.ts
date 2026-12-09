import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateLoader, provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { Student } from '../../../models/student/student.model';
import { AuthService } from '../../../services/auth.service';
import { StudentService } from '../../../services/student.service';
import { OverviewComponent } from './overview.component';

describe('OverviewComponent', () => {
  let component: OverviewComponent;
  let fixture: ComponentFixture<OverviewComponent>;
  let studentService: jasmine.SpyObj<StudentService>;
  const students: Student[] = [
    {
      id: 1, nombre: 'Ada', name: 'Ada', curso: 2, grade: 2,
      grumpidolares: 0,
      energias: {
        Agua: 0, Fuego: 0, Tierra: 0, Aire: 0, Rayo: 0,
        Luz: 0, Oscuridad: 0, Vida: 0, Normal: 0
      },
      medallas: [], objetos: [], rol_encargado: false
    },
    {
      id: 2, nombre: 'Leo', name: 'Leo', curso: 2, grade: 2,
      grumpidolares: 0,
      energias: {
        Agua: 0, Fuego: 0, Tierra: 0, Aire: 0, Rayo: 0,
        Luz: 0, Oscuridad: 0, Vida: 0, Normal: 0
      },
      medallas: [], objetos: [], rol_encargado: false
    }
  ];

  beforeEach(async () => {
    studentService = jasmine.createSpyObj<StudentService>('StudentService', ['getAdminStudents']);
    studentService.getAdminStudents.and.returnValue(of(students));

    await TestBed.configureTestingModule({
      imports: [OverviewComponent],
      providers: [
        { provide: StudentService, useValue: studentService },
        { provide: AuthService, useValue: { getStaffName: () => 'María' } },
        provideRouter([]),
        provideTranslateService({
          loader: {
            provide: TranslateLoader,
            useValue: { getTranslation: () => of({}) }
          }
        })
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OverviewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('uses the authenticated teacher and live student records for the overview', () => {
    expect(studentService.getAdminStudents).toHaveBeenCalled();
    expect(component.teacherName()).toBe('María');
    expect(component.stats().map(stat => stat.value)).toEqual([2, 1]);
    expect(component.studentsInSelectedGrade()).toEqual([]);
  });
});
