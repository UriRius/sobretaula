// Origen de la cuina: llista tancada. El codi es guarda a
// restaurants.cuisine_origin (CHECK de format a la BD).
//   - país ISO 3166-1 (es, it, jp, pe…)
//   - Catalunya: es-ct, l'única regió (té bandera pròpia, la senyera)
//   - sense país: fusio, intl
// Sense comunitats autònomes: només sumaven opcions i al final totes es veien
// amb la bandera espanyola (2026-12-31).
//
// Regla de bandera (flagFor): catalana → senyera; país → la seva bandera;
// sense país (o un codi que no és a la llista) → globus.

export type CuisineGroup = 'aprop' | 'mon' | 'sense'

export type Cuisine = { code: string; name: string; group: CuisineGroup }

export const CUISINES: Cuisine[] = [
  { code: 'es-ct', name: 'Catalana', group: 'aprop' },
  { code: 'es', name: 'Espanyola', group: 'aprop' },

  { code: 'de', name: 'Alemanya', group: 'mon' },
  { code: 'us', name: 'Americana', group: 'mon' },
  { code: 'ar', name: 'Argentina', group: 'mon' },
  { code: 'be', name: 'Belga', group: 'mon' },
  { code: 'br', name: 'Brasilera', group: 'mon' },
  { code: 'gb', name: 'Britànica', group: 'mon' },
  { code: 'co', name: 'Colombiana', group: 'mon' },
  { code: 'kr', name: 'Coreana', group: 'mon' },
  { code: 'cu', name: 'Cubana', group: 'mon' },
  { code: 'et', name: 'Etíop', group: 'mon' },
  { code: 'ph', name: 'Filipina', group: 'mon' },
  { code: 'fr', name: 'Francesa', group: 'mon' },
  { code: 'ge', name: 'Georgiana', group: 'mon' },
  { code: 'gr', name: 'Grega', group: 'mon' },
  { code: 'in', name: 'Índia', group: 'mon' },
  { code: 'id', name: 'Indonèsia', group: 'mon' },
  { code: 'il', name: 'Israeliana', group: 'mon' },
  { code: 'it', name: 'Italiana', group: 'mon' },
  { code: 'jp', name: 'Japonesa', group: 'mon' },
  { code: 'lb', name: 'Libanesa', group: 'mon' },
  { code: 'ma', name: 'Marroquina', group: 'mon' },
  { code: 'mx', name: 'Mexicana', group: 'mon' },
  { code: 'np', name: 'Nepalesa', group: 'mon' },
  { code: 'pk', name: 'Pakistanesa', group: 'mon' },
  { code: 'pe', name: 'Peruana', group: 'mon' },
  { code: 'ir', name: 'Persa', group: 'mon' },
  { code: 'pt', name: 'Portuguesa', group: 'mon' },
  { code: 'ru', name: 'Russa', group: 'mon' },
  { code: 'sn', name: 'Senegalesa', group: 'mon' },
  { code: 'sy', name: 'Síria', group: 'mon' },
  { code: 'th', name: 'Tailandesa', group: 'mon' },
  { code: 'tr', name: 'Turca', group: 'mon' },
  { code: 've', name: 'Veneçolana', group: 'mon' },
  { code: 'vn', name: 'Vietnamita', group: 'mon' },
  { code: 'cn', name: 'Xinesa', group: 'mon' },

  { code: 'fusio', name: 'Fusió', group: 'sense' },
  { code: 'intl', name: 'Internacional', group: 'sense' },
]

const BY_CODE = new Map(CUISINES.map((c) => [c.code, c]))

export function cuisineName(code: string): string {
  return BY_CODE.get(code)?.name ?? code
}

export type FlagKind =
  | { kind: 'senyera' }
  | { kind: 'country'; country: string }
  | { kind: 'globe' }

/** La bandera que es dibuixa per a un codi d'origen. */
export function flagFor(code: string): FlagKind {
  if (code === 'es-ct') return { kind: 'senyera' }
  if (/^[a-z]{2}$/.test(code)) return { kind: 'country', country: code }
  return { kind: 'globe' }
}
