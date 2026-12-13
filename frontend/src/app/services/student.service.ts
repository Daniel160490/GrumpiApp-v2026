import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  AdminStudentWrite,
  Encargado,
  DutyHistoryEntry,
  EnergyInventory,
  RotationStatus,
  Student,
  StudentGrumpi,
  StudentResponse,
  StudentUpdate
} from '../models/student/student.model';
import { API_BASE_URL } from './api-config';
import { ItemTienda } from '../models/itemTienda/itemTienda.model';

@Injectable({ providedIn: 'root' })
export class StudentService {
  private readonly endpoint = `${API_BASE_URL}/students/`;
  private readonly adminEndpoint = `${API_BASE_URL}/admin/students`;

  constructor(private readonly http: HttpClient) {}

  getStudents(curso?: number): Observable<Student[]> {
    const params = curso === undefined
      ? undefined
      : new HttpParams().set('curso', curso);
    return this.http.get<Student[]>(this.endpoint, { params });
  }

  getStudent(id: number): Observable<Student> {
    return this.http.get<Student>(`${this.endpoint}${id}`);
  }

  updateAvatar(id: number, avatarId: number): Observable<{ student: Student }> {
    return this.http.put<{ student: Student }>(`${this.endpoint}${id}/avatar`, { avatar_id: avatarId });
  }

  updateStudent(id: number, changes: StudentUpdate): Observable<StudentResponse> {
    return this.http.patch<StudentResponse>(`${this.endpoint}${id}`, changes);
  }

  getAdminStudents(curso?: number): Observable<Student[]> {
    const params = curso === undefined
      ? undefined
      : new HttpParams().set('curso', curso);
    return this.http.get<{ students: Student[] }>(this.adminEndpoint, { params })
      .pipe(map(response => response.students));
  }

  getEncargados(): Observable<Encargado[]> {
    return this.http.get<{ encargados: Encargado[] }>(`${API_BASE_URL}/admin/encargados`)
      .pipe(map(response => response.encargados));
  }

  assignStudentEncargado(id: number, tipo: string | null): Observable<{ student: Student }> {
    return this.http.put<{ student: Student }>(`${this.adminEndpoint}/${id}/encargado`, { tipo });
  }

  getDutyHistory(id: number): Observable<DutyHistoryEntry[]> {
    return this.http.get<{ historial: DutyHistoryEntry[] }>(`${this.adminEndpoint}/${id}/encargados/historial`)
      .pipe(map(response => response.historial));
  }

  getRotationStatus(curso: number, scope: { teacher_id: number; center_id: number }): Observable<RotationStatus> {
    return this.http.get<RotationStatus>(`${API_BASE_URL}/admin/encargados/rotacion`, {
      params: new HttpParams().set('curso', curso).set('teacher_id', scope.teacher_id).set('center_id', scope.center_id)
    });
  }

  rotateDuties(curso: number, scope: { teacher_id: number; center_id: number }): Observable<RotationStatus> {
    return this.http.post<RotationStatus>(`${API_BASE_URL}/admin/encargados/rotacion`, { curso, ...scope });
  }

  getObjects(): Observable<ItemTienda[]> {
    return this.http
      .get<{ objects: ItemTienda[] }>(`${API_BASE_URL}/objects`)
      .pipe(map(response => response.objects));
  }

  assignStudentObjects(id: number, itemIds: string[]): Observable<{ student: Student }> {
    return this.http.post<{ student: Student }>(
      `${this.adminEndpoint}/${id}/objects`,
      { item_ids: itemIds }
    );
  }

  createAdminStudent(student: AdminStudentWrite): Observable<{ student: Student }> {
    return this.http.post<{ student: Student }>(this.adminEndpoint, student);
  }

  updateAdminStudent(
    id: number,
    student: AdminStudentWrite
  ): Observable<{ student: Student }> {
    return this.http.put<{ student: Student }>(`${this.adminEndpoint}/${id}`, student);
  }

  deleteAdminStudent(id: number): Observable<void> {
    return this.http.delete<void>(`${this.adminEndpoint}/${id}`);
  }

  setStudentPin(id: number, pin: string): Observable<{ student: Student }> {
    return this.http.put<{ student: Student }>(
      `${this.adminEndpoint}/${id}/pin`,
      { pin }
    );
  }

  getStudentGrumpis(id: number): Observable<StudentGrumpi[]> {
    return this.http.get<{ grumpis: StudentGrumpi[] }>(
      `${this.adminEndpoint}/${id}/grumpis`
    ).pipe(map(response => response.grumpis));
  }

  getStudentProfileGrumpis(id: number): Observable<StudentGrumpi[]> {
    return this.http.get<{ grumpis: StudentGrumpi[] }>(
      `${this.endpoint}${id}/grumpis`
    ).pipe(map(response => response.grumpis));
  }

  adjustAdminStudent(
    id: number,
    adjustment: { grumpidolares_delta?: number; energias_delta?: Partial<EnergyInventory> }
  ): Observable<{ student: Student }> {
    return this.http.post<{ student: Student }>(
      `${this.adminEndpoint}/${id}/adjustments`,
      adjustment
    );
  }

  patchAdminStudent(
    id: number,
    changes: StudentUpdate
  ): Observable<{ student: Student }> {
    return this.http.patch<{ student: Student }>(
      `${this.adminEndpoint}/${id}`,
      changes
    );
  }

  removeStudentGrumpi(id: number, studentGrumpiId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.adminEndpoint}/${id}/grumpis/${studentGrumpiId}`
    );
  }

  assignStudentGrumpi(id: number, nGrumpidex: string): Observable<StudentGrumpi> {
    return this.http.post<{ grumpi: StudentGrumpi }>(
      `${this.adminEndpoint}/${id}/grumpis`,
      { n_grumpidex: nGrumpidex }
    ).pipe(map(response => response.grumpi));
  }

  evolveStudentGrumpi(
    studentId: number,
    studentGrumpiId: number,
    targetNGrumpidex: string
  ): Observable<StudentGrumpi> {
    return this.http.post<{ grumpi: StudentGrumpi }>(
      `${this.adminEndpoint}/${studentId}/grumpis/${studentGrumpiId}/evolve`,
      { target_n_grumpidex: targetNGrumpidex }
    ).pipe(map(response => response.grumpi));
  }
}
