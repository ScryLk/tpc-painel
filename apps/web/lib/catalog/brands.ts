export const BRANDS: Array<{
  name: string
  slug: string
  logo: string
  mono?: boolean
}> = [
  { name: 'Volkswagen', slug: 'volkswagen', logo: '/logos/volkswagen.png', mono: true },
  { name: 'Audi', slug: 'audi', logo: '/logos/audi.png', mono: true },
  { name: 'BMW', slug: 'bmw', logo: '/logos/bmw.png' },
  { name: 'Porsche', slug: 'porsche', logo: '/logos/porsche.png', mono: true },
  { name: 'Toyota', slug: 'toyota', logo: '/logos/toyota.png', mono: true },
  { name: 'Mercedes', slug: 'mercedes', logo: '/logos/mercedes.png' },
  { name: 'Ford', slug: 'ford', logo: '/logos/ford.png' },
  { name: 'Chevrolet', slug: 'chevrolet', logo: '/logos/chevrolet.png', mono: true },
  { name: 'Renault', slug: 'renault', logo: '/logos/renault.png', mono: true },
  { name: 'Fiat', slug: 'fiat', logo: '/logos/fiat.png', mono: true },
  { name: 'Honda', slug: 'honda', logo: '/logos/honda.png' },
  { name: 'Hyundai', slug: 'hyundai', logo: '/logos/hyundai.svg', mono: true },
]

export const isKnownBrand = (name: string | undefined) =>
  Boolean(name && BRANDS.some((b) => b.name === name))
