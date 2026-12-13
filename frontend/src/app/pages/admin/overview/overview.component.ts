import { Component, computed, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Student } from '../../../models/student/student.model';
import { AuthService } from '../../../services/auth.service';
import { StudentService } from '../../../services/student.service';
import { FeedbackModalComponent } from '../../../shared/feedback-modal.component';

@Component({
  standalone: true,
  imports: [CommonModule, DatePipe, RouterModule, TranslateModule, FeedbackModalComponent],
  templateUrl: './overview.component.html',
  styleUrls: ['./overview.component.scss']
})
export class OverviewComponent implements OnInit, OnDestroy {
  readonly teacherName = signal<string | null>(null);
  readonly currentTime = signal(new Date());
  readonly showStudentDirectory = signal(false);
  readonly selectedGrade = signal<number | null>(null);
  readonly grades = [1, 2, 3, 4, 5, 6];
  readonly allStudents = signal<Student[]>([]);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly studentsInSelectedGrade = computed(() => {
    const grade = this.selectedGrade();
    return grade === null
      ? []
      : this.allStudents().filter(student => student.curso === grade);
  });
  readonly stats = computed(() => [
    {
      id: 'students',
      label: 'ADMIN_OVERVIEW.STUDENTS',
      value: this.allStudents().length,
      icon: '🎓'
    },
    {
      id: 'courses',
      label: 'ADMIN_OVERVIEW.ACTIVE_COURSES',
      value: new Set(this.allStudents().map(student => student.curso)).size,
      icon: '📚'
    }
  ]);

  private clockInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly studentService: StudentService
  ) {}

  ngOnInit(): void {
    this.teacherName.set(this.authService.getStaffName());
    this.clockInterval = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.loadStudents();
  }

  ngOnDestroy(): void {
    if (this.clockInterval !== null) {
      clearInterval(this.clockInterval);
    }
  }

  loadStudents(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.allStudents.set([]);
    this.studentService.getAdminStudents().subscribe({
      next: students => {
        this.allStudents.set(students);
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('ADMIN_OVERVIEW.ERROR.LOAD');
        this.isLoading.set(false);
      }
    });
  }

  toggleDirectory(): void {
    this.showStudentDirectory.update(open => !open);
    if (!this.selectedGrade() && this.allStudents().length > 0) {
      this.selectedGrade.set(this.allStudents()[0].curso);
    }
  }
}
