import { describe, expect, it } from 'vitest'
import { BRANDS } from './brands'
import { vehicleFromLead } from './lead-vehicle'
import { VEHICLE_CATALOG, getYearsForModel } from './vehicles'

describe('Veículos da Garagem e do CRM', () => {
  it('oferece os mesmos fabricantes nos dois cadastros', () => {
    expect(BRANDS.map((b) => b.name).sort()).toEqual(Object.keys(VEHICLE_CATALOG).sort())
  })
  it('reconhece fabricante, modelo e ano de um lead', () => {
    expect(vehicleFromLead(' volkswagen  golf GTI 2019 ')).toEqual({
      brand: 'Volkswagen',
      model: 'Golf GTI',
      year: '2019',
    })
    expect(vehicleFromLead('hilux', '2021')).toEqual({
      brand: 'Toyota',
      model: 'Hilux',
      year: '2021',
    })
  })
  it('mantém uma versão fora do catálogo e prioriza o ano separado', () => {
    expect(vehicleFromLead('Audi A3 Sedan 2020', '2021')).toEqual({
      brand: 'Audi',
      model: 'A3 Sedan',
      year: '2021',
    })
  })
  it('não inventa fabricante para um modelo desconhecido', () => {
    expect(vehicleFromLead('Modelo sob medida', '2020')).toEqual({
      brand: '',
      model: '',
      year: '2020',
    })
  })
  it('restringe a lista de anos ao período de fabricação do modelo', () => {
    const years = getYearsForModel('Volkswagen', 'Golf TSI', 2027)
    expect(years[0]).toBe(2020)
    expect(years.at(-1)).toBe(2014)
  })
})
