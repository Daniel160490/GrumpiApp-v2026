export type GrumpiImageVariant = 'how-to' | 'general';

export function getGrumpiImagePath(
  nGrumpidex: string,
  variant: GrumpiImageVariant
): string {
  const code = normalizeGrumpidex(nGrumpidex);
  if (!code) {
    return 'assets/logo/logoApp.png';
  }

  if (variant === 'general') {
    if (code === '022') {
      return 'assets/grumpis/general/022.\u200e1.png';
    }
    if (code === 'E5.2') {
      return 'assets/grumpis/general/E5.2.png';
    }
    return `assets/grumpis/general/${code}.1.png`;
  }

  if (code === '001') {
    return 'assets/grumpis/howToGetGrumpis/_001._1.jpg';
  }
  if (/^00[2-5]$/.test(code)) {
    return `assets/grumpis/howToGetGrumpis/${code}.png`;
  }
  if (code === 'E5.2') {
    return 'assets/grumpis/howToGetGrumpis/E5.2.png';
  }
  return `assets/grumpis/howToGetGrumpis/${code}.1.png`;
}

export function getObjectImagePath(value: unknown): string | null {
  const candidates: string[] = [];
  if (typeof value === 'string') {
    candidates.push(value);
  } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const item = value as Record<string, unknown>;
    for (const field of ['nombre', 'name', 'id', 'codigo']) {
      if (typeof item[field] === 'string' || typeof item[field] === 'number') {
        candidates.push(String(item[field]));
      }
    }
  }

  const objectFiles: Record<string, string> = {
    '1': 'Pocion.1.png',
    pocion: 'Pocion.1.png',
    pocionenergia: 'Pocion.1.png',
    potion: 'Pocion.1.png',
    '2': 'Antidoto.1.png',
    antidoto: 'Antidoto.1.png',
    antidote: 'Antidoto.1.png',
    '3': 'Despertador.1.png',
    despertador: 'Despertador.1.png',
    alarmclock: 'Despertador.1.png',
    '4': 'Gafas_de_sol.1.png',
    gafasdesol: 'Gafas_de_sol.1.png',
    sunglass: 'Gafas_de_sol.1.png',
    sunglasses: 'Gafas_de_sol.1.png',
    '5': 'Desfibrilador.1.png',
    desfibrilador: 'Desfibrilador.1.png',
    defibrillator: 'Desfibrilador.1.png',
    '6': 'Extintor.1.png',
    extintor: 'Extintor.1.png',
    extinguisher: 'Extintor.1.png'
  };

  for (const candidate of candidates) {
    const key = candidate
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const file = objectFiles[key];
    if (file) {
      return `assets/objects/${file}`;
    }
  }
  return null;
}

function normalizeGrumpidex(value: string): string {
  const code = value
    .replace(/[\u200b-\u200f\uFEFF]/g, '')
    .trim()
    .toUpperCase();
  return /^\d+$/.test(code) ? code.padStart(3, '0') : code;
}
