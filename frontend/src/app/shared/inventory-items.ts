import { BackpackItem, Student } from '../models/student/student.model';
import { getObjectImagePath } from './image-assets';

export interface InventoryViewItem extends BackpackItem {
  imagePath: string | null;
}

export function getInventoryItems(student: Student): InventoryViewItem[] {
  const items = student.mochila ?? legacyItems(student.objetos);
  return items.map(item => ({
    id: item.id,
    nombre: typeof item.nombre === 'string' ? item.nombre : null,
    cantidad: typeof item.cantidad === 'number' && Number.isFinite(item.cantidad) ? item.cantidad : null,
    descripcion: typeof item.descripcion === 'string' ? item.descripcion : null,
    icono: typeof item.icono === 'string' ? item.icono : null,
    imagePath: getObjectImagePath(item)
  }));
}

function legacyItems(inventory: Student['objetos']): BackpackItem[] {
  const entries: [string | null, unknown][] = Array.isArray(inventory)
    ? inventory.map(value => [null, value])
    : Object.entries(inventory);
  return entries.map(([key, value]) => {
    const data = value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown> : null;
    const rawId = data?.['id'] ?? key ?? (typeof value === 'string' || typeof value === 'number' ? value : null);
    const rawName = data?.['nombre'] ?? data?.['name'] ?? rawId;
    const rawQuantity = data?.['cantidad'] ?? data?.['quantity'] ?? (key === null ? 1 : value);
    const description = data?.['descripcion'] ?? data?.['description'];
    const icon = data?.['icono'] ?? data?.['icon'];
    return {
      id: typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : null,
      nombre: typeof rawName === 'string' || typeof rawName === 'number' ? String(rawName) : null,
      cantidad: typeof rawQuantity === 'number' ? rawQuantity : null,
      descripcion: typeof description === 'string' ? description : null,
      icono: typeof icon === 'string' ? icon : null
    };
  });
}
