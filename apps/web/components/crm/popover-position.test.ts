import { describe, expect, it } from 'vitest'
import { popoverVerticalPosition } from './popover-position'

describe('posicionamento dos seletores do CRM', () => {
  const bounds = { top: 8, bottom: 512 }

  it('abre abaixo quando o calendário completo cabe', () => {
    expect(popoverVerticalPosition(bounds, { top: 40, bottom: 90 }, 320, 8)).toEqual({ top: 98, maxHeight: 320 })
  })

  it('abre acima quando a parte inferior da ficha tem pouco espaço', () => {
    expect(popoverVerticalPosition(bounds, { top: 420, bottom: 470 }, 320, 8)).toEqual({ top: 92, maxHeight: 320 })
  })

  it('usa a altura total disponível quando não cabe de um lado do campo', () => {
    expect(popoverVerticalPosition(bounds, { top: 230, bottom: 280 }, 320, 8)).toEqual({ top: 192, maxHeight: 320 })
  })

  it('limita a altura para permitir a rolagem interna em telas mais baixas que o seletor', () => {
    expect(popoverVerticalPosition({ top: 8, bottom: 242 }, { top: 100, bottom: 145 }, 320, 8)).toEqual({ top: 8, maxHeight: 234 })
  })
})
