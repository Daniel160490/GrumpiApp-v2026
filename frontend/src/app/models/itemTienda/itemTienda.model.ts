import type { Student } from '../student/student.model';

export interface ItemTienda {
  id: string;
  name: string;
  description: string;
  cost: number;
  icon: string;
  category: 'objetos' | 'grumpis' | 'mejoras';
  color: string;
}

export interface ShopResponse {
  grumpidolares: number;
  student: Student;
  items: ItemTienda[];
}

export interface ShopPurchaseResponse {
  item: ItemTienda;
  grumpidolares: number;
  student: Student;
}
