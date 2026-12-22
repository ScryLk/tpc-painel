'use client'

import { useState } from 'react'
import { TpcDropdown } from '@/app/garagem/_components/TpcDropdown'
import { BrandGrid } from '@/components/vehicles/BrandGrid'
import { isKnownBrand } from '@/lib/catalog/brands'
import { getModelsForBrand, getYearsForModel } from '@/lib/catalog/vehicles'
import { input, type VehicleDraft } from './sales-model'

const other = '__other__'
const maxYear = new Date().getFullYear() + 1

export function VehicleFields({
  draft,
  setDraft,
}: {
  draft: VehicleDraft
  setDraft: (draft: VehicleDraft) => void
}) {
  const { brand, model, year } = draft
  const [customBrand, setCustomBrand] = useState(!!brand && !isKnownBrand(brand))
  const knownBrand = isKnownBrand(brand) ? brand : undefined
  const models = getModelsForBrand(knownBrand)
  const years = getYearsForModel(knownBrand, model, maxYear)
  const [customModel, setCustomModel] = useState(
    () => !!model && !models.some((m) => m.name === model),
  )
  const [customYear, setCustomYear] = useState(() => !!year && !years.includes(Number(year)))

  function changeBrand(next: string, manual: boolean) {
    if (next === brand && manual === customBrand) return
    setCustomBrand(manual)
    setCustomModel(manual)
    setCustomYear(false)
    setDraft({ brand: next, model: '', year: brand || model ? '' : year })
  }

  function changeModel(next: string, manual: boolean) {
    if (next === model && manual === customModel) return
    const remainingYear = !model || (manual && customModel) ? year : ''
    setCustomModel(manual)
    setCustomYear(
      !!remainingYear &&
        !getYearsForModel(knownBrand, next, maxYear).includes(Number(remainingYear)),
    )
    setDraft({ brand, model: next, year: remainingYear })
  }

  return (
    <fieldset className="grid min-w-0 gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-[#ccc]">Marca</span>
        <button
          type="button"
          className="min-h-8 text-[13px] font-medium text-[#ff9289] hover:underline"
          onClick={() => changeBrand('', !customBrand)}
        >
          {customBrand ? 'Ver marcas' : 'Outra marca'}
        </button>
      </div>
      {customBrand ? (
        <input
          className={input}
          name="brand"
          aria-label="Marca"
          autoComplete="off"
          autoFocus={!brand}
          required
          minLength={2}
          maxLength={60}
          placeholder="Digite a marca"
          value={brand}
          onChange={(e) => changeBrand(e.target.value, true)}
        />
      ) : (
        <BrandGrid compact value={brand} onChange={(value) => changeBrand(value, false)} />
      )}
      <div className="grid min-w-0 gap-2">
        <span className="text-[13px] text-[#ccc]">Modelo</span>
        {!customBrand && brand && (
          <TpcDropdown
            key={brand}
            ariaLabel="Modelo"
            placeholder="Selecione o modelo"
            searchable
            searchPlaceholder="Buscar modelo…"
            value={customModel ? other : model}
            options={[
              ...models.map((m) => ({ value: m.name, label: m.name })),
              { value: other, label: 'Outro modelo (digitar)', accent: true },
            ]}
            onChange={(v) => changeModel(v === other ? '' : v, v === other)}
          />
        )}
        {customModel && (
          <input
            className={input}
            aria-label="Digitar modelo"
            name="model"
            required
            minLength={2}
            maxLength={60}
            value={model}
            placeholder="Digite o modelo"
            onChange={(e) => changeModel(e.target.value, true)}
          />
        )}
        {!brand && !customModel && (
          <input
            aria-label="Modelo"
            className={input}
            disabled
            placeholder="Selecione a marca primeiro"
          />
        )}
      </div>
      <div className="grid min-w-0 gap-2">
        <span className="text-[13px] text-[#ccc]">Ano</span>
        {model.trim().length >= 2 ? (
          <TpcDropdown
            ariaLabel="Ano"
            placeholder="Selecione o ano"
            searchable
            numeric
            searchPlaceholder="Buscar ano…"
            value={customYear ? other : year}
            options={[
              ...years.map((y) => ({ value: String(y), label: String(y) })),
              { value: other, label: 'Outro ano (digitar)', accent: true },
            ]}
            onChange={(v) => {
              setCustomYear(v === other)
              setDraft({ ...draft, year: v === other ? '' : v })
            }}
          />
        ) : (
          <input
            className={input}
            aria-label="Ano"
            disabled
            value={year}
            placeholder="Selecione o modelo primeiro"
          />
        )}
        {customYear && model.trim().length >= 2 && (
          <input
            className={input + ' [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'}
            name="year"
            aria-label="Digitar ano"
            type="number"
            inputMode="numeric"
            min={1980}
            max={maxYear}
            required
            value={year}
            placeholder={'1980 a ' + maxYear}
            onChange={(e) => setDraft({ ...draft, year: e.target.value })}
          />
        )}
      </div>
    </fieldset>
  )
}
