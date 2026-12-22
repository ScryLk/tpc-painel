import { Role, type Prisma } from '@tpc/db'

type Match = {
  source: 'Garagem' | 'CRM'
  client: string
  email: string | null
  phone: string | null
  brand: string
  model: string
  year: number
}

const limit = 10

export async function lookupPlate(db: Prisma.TransactionClient, plate: string) {
  const [cars, deals] = await Promise.all([
    db.car.findMany({
      where: {
        plate,
        deletedAt: null,
        user: { role: Role.CUSTOMER, deletedAt: null, pendingDeletion: false },
      },
      select: {
        brand: true,
        model: true,
        year: true,
        user: { select: { name: true, email: true, phone: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: limit + 1,
    }),
    // Cada visita pode gerar uma oportunidade. Agrupe antes de limitar os resultados.
    db.crmDeal.groupBy({
      by: ['client', 'email', 'phone', 'brand', 'model', 'year'],
      where: { plate, brand: { not: null }, model: { not: null }, year: { not: null } },
      orderBy: { _max: { createdAt: 'desc' } },
      take: limit + 1,
    }),
  ])

  const matches = new Map<string, Match>()
  function add(item: Match) {
    const digits = item.phone?.replace(/\D/g, '') ?? ''
    const phone = /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits
    const key = JSON.stringify(
      [item.client, item.email, phone, item.brand, item.model, item.year].map((value) =>
        String(value ?? '')
          .trim()
          .toLowerCase(),
      ),
    )
    if (!matches.has(key)) matches.set(key, item)
  }
  for (const { user, ...vehicle } of cars) {
    add({ source: 'Garagem', client: user.name, email: user.email, phone: user.phone, ...vehicle })
  }
  for (const { client, email, phone, brand, model, year } of deals) {
    if (brand && model && year) add({ source: 'CRM', client, email, phone, brand, model, year })
  }
  return {
    matches: Array.from(matches.values()).slice(0, limit),
    truncated: cars.length > limit || deals.length > limit || matches.size > limit,
  }
}
