export interface Ataque {
  nombre: string;
  efecto: string;
  tipo?: string;
}

export interface Grumpi {
  id: number;
  trainer_id: number;
  nombre: string;
  PS: number;
  n_grumpidex: string;
  clase: string;
  img_general: string | null;
  img_conseguir: string | null;
  descripcion: string | null;
  Ciclo1?: string | null;
  Ciclo2?: string | null;
  Ciclo3?: string | null;
  ataques: Ataque[];
  tipo: string;
}
