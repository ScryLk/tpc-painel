export function popoverVerticalPosition(
  bounds: { top: number; bottom: number },
  anchor: { top: number; bottom: number },
  desiredHeight: number,
  gap: number,
) {
  const height = Math.max(0, Math.min(desiredHeight, bounds.bottom - bounds.top))
  const below = bounds.bottom - anchor.bottom - gap
  const above = anchor.top - bounds.top - gap
  const opensAbove = below < height && above > below
  const preferredTop = opensAbove ? anchor.top - gap - height : anchor.bottom + gap

  return {
    top: Math.max(bounds.top, Math.min(preferredTop, bounds.bottom - height)),
    maxHeight: height,
  }
}
