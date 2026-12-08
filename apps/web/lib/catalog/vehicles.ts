import type { MotorType } from '@tpc/lib/validators'

export interface VehicleModelSpec {
  name: string
  startYear: number
  endYear?: number // undefined = currentYear + 1
  defaultMotor?: MotorType
}

export const VEHICLE_CATALOG: Record<string, VehicleModelSpec[]> = {
  Volkswagen: [
    { name: 'Amarok 2.0 TDI', startYear: 2010, endYear: 2022, defaultMotor: 'diesel' },
    { name: 'Amarok V6', startYear: 2018, defaultMotor: 'diesel' },
    { name: 'Fusca TSI', startYear: 2013, endYear: 2016, defaultMotor: 'turbo' },
    { name: 'Golf GTI', startYear: 1995, defaultMotor: 'turbo' },
    { name: 'Golf TSI', startYear: 2014, endYear: 2020, defaultMotor: 'turbo' },
    { name: 'Jetta GLI', startYear: 2019, defaultMotor: 'turbo' },
    { name: 'Jetta TSI', startYear: 2011, endYear: 2020, defaultMotor: 'turbo' },
    { name: 'Nivus', startYear: 2021, defaultMotor: 'turbo' },
    { name: 'Passat', startYear: 2006, endYear: 2020, defaultMotor: 'turbo' },
    { name: 'Polo GTS', startYear: 2020, defaultMotor: 'turbo' },
    { name: 'Polo TSI', startYear: 2018, defaultMotor: 'turbo' },
    { name: 'Saveiro', startYear: 2000, defaultMotor: 'flex' },
    { name: 'T-Cross', startYear: 2020, defaultMotor: 'turbo' },
    { name: 'Taos', startYear: 2022, defaultMotor: 'turbo' },
    { name: 'Tiguan R-Line', startYear: 2018, defaultMotor: 'turbo' },
    { name: 'Up! TSI', startYear: 2015, endYear: 2021, defaultMotor: 'turbo' },
    { name: 'Virtus', startYear: 2018, defaultMotor: 'turbo' },
  ],
  Audi: [
    { name: 'A3 Sedan / Sportback', startYear: 2000, defaultMotor: 'turbo' },
    { name: 'A4', startYear: 2002, defaultMotor: 'turbo' },
    { name: 'A5', startYear: 2010, defaultMotor: 'turbo' },
    { name: 'Q3', startYear: 2013, defaultMotor: 'turbo' },
    { name: 'Q5', startYear: 2010, defaultMotor: 'turbo' },
    { name: 'Q7', startYear: 2007, defaultMotor: 'turbo' },
    { name: 'Q8', startYear: 2019, defaultMotor: 'turbo' },
    { name: 'RS3', startYear: 2012, defaultMotor: 'turbo' },
    { name: 'RS6 Avant', startYear: 2014, defaultMotor: 'turbo' },
    { name: 'RS Q3', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'S3', startYear: 2009, defaultMotor: 'turbo' },
    { name: 'TT / TTS', startYear: 2007, endYear: 2023, defaultMotor: 'turbo' },
  ],
  BMW: [
    { name: '118i / 120i', startYear: 2010, defaultMotor: 'turbo' },
    { name: 'M135i / M140i', startYear: 2013, defaultMotor: 'turbo' },
    { name: '220i / M235i', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'M2', startYear: 2016, defaultMotor: 'turbo' },
    { name: '320i', startYear: 2006, defaultMotor: 'turbo' },
    { name: '328i / 330i', startYear: 2012, defaultMotor: 'turbo' },
    { name: 'M340i', startYear: 2020, defaultMotor: 'turbo' },
    { name: 'M3', startYear: 2008, defaultMotor: 'turbo' },
    { name: '420i / 430i', startYear: 2014, defaultMotor: 'turbo' },
    { name: 'M4', startYear: 2015, defaultMotor: 'turbo' },
    { name: '530i / 540i', startYear: 2012, defaultMotor: 'turbo' },
    { name: 'X1', startYear: 2010, defaultMotor: 'turbo' },
    { name: 'X3', startYear: 2011, defaultMotor: 'turbo' },
    { name: 'X4', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'X5', startYear: 2008, defaultMotor: 'turbo' },
    { name: 'X6', startYear: 2009, defaultMotor: 'turbo' },
    { name: 'Z4', startYear: 2009, defaultMotor: 'turbo' },
  ],
  Porsche: [
    { name: '718 Boxster', startYear: 2017, defaultMotor: 'turbo' },
    { name: '718 Cayman', startYear: 2017, defaultMotor: 'turbo' },
    { name: '911 Carrera / S / GTS', startYear: 2005, defaultMotor: 'turbo' },
    { name: '911 Turbo / Turbo S', startYear: 2007, defaultMotor: 'turbo' },
    { name: 'Cayenne', startYear: 2005, defaultMotor: 'turbo' },
    { name: 'Macan', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'Panamera', startYear: 2010, defaultMotor: 'turbo' },
  ],
  Toyota: [
    { name: 'Camry', startYear: 2007, defaultMotor: 'hybrid' },
    { name: 'Corolla', startYear: 2003, defaultMotor: 'flex' },
    { name: 'Corolla Cross', startYear: 2022, defaultMotor: 'flex' },
    { name: 'GR Corolla', startYear: 2023, defaultMotor: 'turbo' },
    { name: 'Hilux', startYear: 2005, defaultMotor: 'diesel' },
    { name: 'RAV4', startYear: 2007, defaultMotor: 'hybrid' },
    { name: 'SW4', startYear: 2006, defaultMotor: 'diesel' },
    { name: 'Yaris', startYear: 2019, defaultMotor: 'flex' },
  ],
  Mercedes: [
    { name: 'A200 / A250', startYear: 2013, defaultMotor: 'turbo' },
    { name: 'A35 / A45 AMG', startYear: 2014, defaultMotor: 'turbo' },
    { name: 'C180 / C200', startYear: 2008, defaultMotor: 'turbo' },
    { name: 'C250 / C300', startYear: 2012, defaultMotor: 'turbo' },
    { name: 'C43 / C63 AMG', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'CLA 200 / 250', startYear: 2014, defaultMotor: 'turbo' },
    { name: 'CLA 35 / 45 AMG', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'E300 / E63 AMG', startYear: 2012, defaultMotor: 'turbo' },
    { name: 'GLA 200 / 250 / 45 AMG', startYear: 2015, defaultMotor: 'turbo' },
    { name: 'GLC 250 / 300 / 43 AMG', startYear: 2016, defaultMotor: 'turbo' },
    { name: 'GLE', startYear: 2016, defaultMotor: 'diesel' },
  ],
  Ford: [
    { name: 'Bronco Sport', startYear: 2021, defaultMotor: 'turbo' },
    { name: 'EcoSport', startYear: 2004, endYear: 2021, defaultMotor: 'flex' },
    { name: 'Fiesta', startYear: 2003, endYear: 2019, defaultMotor: 'flex' },
    { name: 'Focus', startYear: 2001, endYear: 2019, defaultMotor: 'flex' },
    { name: 'Fusion', startYear: 2006, endYear: 2020, defaultMotor: 'turbo' },
    { name: 'Maverick', startYear: 2022, defaultMotor: 'turbo' },
    { name: 'Mustang GT', startYear: 2015, defaultMotor: 'atmo' },
    { name: 'Ranger', startYear: 2005, defaultMotor: 'diesel' },
    { name: 'Ranger Raptor', startYear: 2024, defaultMotor: 'turbo' },
    { name: 'Territory', startYear: 2021, defaultMotor: 'turbo' },
  ],
  Chevrolet: [
    { name: 'Camaro SS', startYear: 2011, endYear: 2024, defaultMotor: 'atmo' },
    { name: 'Cruze', startYear: 2012, endYear: 2024, defaultMotor: 'turbo' },
    { name: 'Equinox', startYear: 2018, defaultMotor: 'turbo' },
    { name: 'Montana', startYear: 2004, defaultMotor: 'turbo' },
    { name: 'Onix / Onix Plus', startYear: 2013, defaultMotor: 'turbo' },
    { name: 'S10', startYear: 2005, defaultMotor: 'diesel' },
    { name: 'Silverado', startYear: 2024, defaultMotor: 'atmo' },
    { name: 'Tracker', startYear: 2014, defaultMotor: 'turbo' },
    { name: 'Trailblazer', startYear: 2013, defaultMotor: 'diesel' },
  ],
  Renault: [
    { name: 'Captur', startYear: 2018, endYear: 2023, defaultMotor: 'turbo' },
    { name: 'Duster', startYear: 2012, defaultMotor: 'flex' },
    { name: 'Fluence GT', startYear: 2013, endYear: 2016, defaultMotor: 'turbo' },
    { name: 'Kardian', startYear: 2024, defaultMotor: 'turbo' },
    { name: 'Kwid', startYear: 2018, defaultMotor: 'flex' },
    { name: 'Oroch', startYear: 2016, defaultMotor: 'flex' },
    { name: 'Sandero R.S.', startYear: 2016, endYear: 2022, defaultMotor: 'atmo' },
  ],
  Fiat: [
    { name: '500 Abarth', startYear: 2014, endYear: 2016, defaultMotor: 'turbo' },
    { name: 'Argo', startYear: 2018, defaultMotor: 'flex' },
    { name: 'Bravo T-Jet', startYear: 2011, endYear: 2016, defaultMotor: 'turbo' },
    { name: 'Cronos', startYear: 2018, defaultMotor: 'flex' },
    { name: 'Fastback / Fastback Abarth', startYear: 2023, defaultMotor: 'turbo' },
    { name: 'Mobi', startYear: 2017, defaultMotor: 'flex' },
    { name: 'Pulse / Pulse Abarth', startYear: 2022, defaultMotor: 'turbo' },
    { name: 'Punto T-Jet', startYear: 2009, endYear: 2016, defaultMotor: 'turbo' },
    { name: 'Strada', startYear: 2005, defaultMotor: 'flex' },
    { name: 'Toro', startYear: 2016, defaultMotor: 'diesel' },
  ],
  Honda: [
    { name: 'Accord', startYear: 2006, defaultMotor: 'hybrid' },
    { name: 'City', startYear: 2010, defaultMotor: 'flex' },
    { name: 'Civic', startYear: 2001, defaultMotor: 'flex' },
    { name: 'Civic Si', startYear: 2007, endYear: 2021, defaultMotor: 'turbo' },
    { name: 'Civic Type R', startYear: 2023, defaultMotor: 'turbo' },
    { name: 'CR-V', startYear: 2007, defaultMotor: 'turbo' },
    { name: 'Fit', startYear: 2004, endYear: 2021, defaultMotor: 'flex' },
    { name: 'HR-V', startYear: 2016, defaultMotor: 'turbo' },
    { name: 'ZR-V', startYear: 2024, defaultMotor: 'gasoline' },
  ],
  Hyundai: [
    { name: 'Azera', startYear: 2008, endYear: 2020, defaultMotor: 'atmo' },
    { name: 'Creta', startYear: 2017, defaultMotor: 'turbo' },
    { name: 'Elantra', startYear: 2012, endYear: 2019, defaultMotor: 'flex' },
    { name: 'HB20 / HB20S', startYear: 2013, defaultMotor: 'turbo' },
    { name: 'i30', startYear: 2009, endYear: 2016, defaultMotor: 'atmo' },
    { name: 'ix35', startYear: 2011, endYear: 2022, defaultMotor: 'flex' },
    { name: 'Santa Fe', startYear: 2007, endYear: 2020, defaultMotor: 'atmo' },
    { name: 'Tucson', startYear: 2005, defaultMotor: 'turbo' },
    { name: 'Veloster', startYear: 2012, endYear: 2014, defaultMotor: 'atmo' },
  ],
}

export function getModelsForBrand(brand: string | undefined): VehicleModelSpec[] {
  if (!brand) return []
  return VEHICLE_CATALOG[brand] ?? []
}

export function getYearsForModel(
  brand: string | undefined,
  model: string | undefined,
  maxYear: number,
): number[] {
  const models = getModelsForBrand(brand)
  const match = models.find((m) => m.name === model)
  const start = match ? match.startYear : 1980
  const end = match?.endYear ? Math.min(match.endYear, maxYear) : maxYear
  const years: number[] = []
  for (let y = end; y >= start; y -= 1) {
    years.push(y)
  }
  return years
}
