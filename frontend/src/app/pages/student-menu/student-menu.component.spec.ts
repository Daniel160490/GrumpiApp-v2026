import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { StudentMenuComponent } from './student-menu.component';
import { StudentService } from '../../services/student.service';
import { AuthService } from '../../services/auth.service';

describe('StudentMenuComponent', () => {
  let component: StudentMenuComponent;
  let fixture: ComponentFixture<StudentMenuComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentMenuComponent],
      providers: [
        {
          provide: StudentService,
          useValue: {
            getStudent: () => of({ nombre: 'Ada', rol_encargado: false })
          }
        },
        {
          provide: AuthService,
          useValue: { getStudentId: () => 1, logout: () => undefined }
        },
        provideRouter([])
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(StudentMenuComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

});
