export const ENERGY_TYPES = [
  'Agua',
  'Fuego',
  'Tierra',
  'Aire',
  'Rayo',
  'Luz',
  'Oscuridad',
  'Vida',
  'Normal'
] as const;

export type EnergyType = typeof ENERGY_TYPES[number];

export type EnergyInventory = Record<EnergyType, number>;

export interface BackpackItem {
  id: string | null;
  nombre: string | null;
  cantidad: number | null;
  descripcion: string | null;
  icono: string | null;
}

export interface Encargado {
  tipo: string;
  nombre: string;
  descripcion: string;
  imagen: string;
}

export interface Student {
  id: number;
  nombre: string;
  name: string;
  curso: number;
  grade: number;
  grumpidolares: number;
  energias: EnergyInventory;
  medallas: number[];
  objetos: unknown[] | Record<string, unknown>;
  mochila?: BackpackItem[];
  avatar_id?: number | null;
  rol_encargado: boolean;
  encargado?: Encargado | null;
  center_id: number | null;
  teacher_id?: number | null;
  access_code?: string | null;
  access_token?: string | null;
  pin?: string | null;
  pin_configured?: boolean;
}

export interface AdminStudentWrite {
  nombre: string;
  curso: number;
  grumpidolares: number;
  energias: EnergyInventory;
  medallas: number[];
  rol_encargado: boolean;
  center_id: number;
}

export interface StudentGrumpi {
  id: number;
  student_id: number;
  n_grumpidex: string;
  nombre: string;
  tipo: string;
  PS: number;
  clase: string;
  img_general: string | null;
}

export type StudentUpdate = Partial<
  Pick<Student, 'curso' | 'grumpidolares' | 'energias' | 'medallas' | 'objetos' | 'rol_encargado' | 'center_id'>
>;

export interface StudentResponse {
  message: string;
  student: Student;
}
