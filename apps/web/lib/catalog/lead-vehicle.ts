import { BRANDS } from './brands'
import { getModelsForBrand } from './vehicles'

// A landing envia texto livre. Só deduzir a marca de um modelo exato e inequívoco.
export function vehicleFromLead(vehicle?: string | null, year?: string | null) {
  const value = vehicle?.trim().replace(/\s+/g, ' ') ?? ''
  const tail = value.match(/\s+((?:19|20)\d{2})$/)
  const label = tail ? value.slice(0, tail.index) : value
  const lower = label.toLowerCase()
  const recognized = BRANDS.find(
    ({ name }) => lower === name.toLowerCase() || lower.startsWith(name.toLowerCase() + ' '),
  )
  const matches = BRANDS.flatMap(({ name }) =>
    getModelsForBrand(name)
      .filter((model) => model.name.toLowerCase() === lower)
      .map((model) => ({ brand: name, model: model.name })),
  )
  const brand = recognized?.name ?? (matches.length === 1 ? matches[0]!.brand : '')
  const raw = recognized ? label.slice(brand.length).trim() : label
  const model =
    getModelsForBrand(brand).find((m) => m.name.toLowerCase() === raw.toLowerCase())?.name ??
    (brand ? raw : '')
  return { brand, model, year: year?.trim() || tail?.[1] || '' }
}
