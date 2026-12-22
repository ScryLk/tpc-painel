import { Prisma } from '@tpc/db'
import { crmViewCriteria } from '@tpc/lib/business'
import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import { ConflictError, NotFoundError } from '../../lib/errors.js'

const uuid = z.string().uuid()
const viewFields = z.object({ name: z.string().trim().min(1).max(60).regex(/^[^\u0000]*$/), criteria: crmViewCriteria, mode: z.enum(['kanban', 'list']) }).strict()
const publicView = { id: true, name: true, criteria: true, mode: true, active: true, updatedAt: true }
const normalizeView = <T extends { criteria: unknown }>(view: T) => ({ ...view, criteria: crmViewCriteria.parse(view.criteria) })

async function lockViews(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw(Prisma.sql`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`)
}
function handleConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictError('CRM_VIEW_NAME', 'Já existe uma visão com este nome.')
  throw error
}

export function registerSavedViewRoutes(app: FastifyInstance) {
  const db = app.prisma
  app.get('/admin/crm/views', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const views = await db.crmSavedView.findMany({ where: { userId: req.user!.id }, select: publicView, orderBy: [{ active: 'desc' }, { name: 'asc' }] })
    return { views: views.map(normalizeView) }
  })

  app.post('/admin/crm/views', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id, ...body } = viewFields.extend({ id: uuid }).parse(req.body)
    const userId = req.user!.id
    try {
      return await db.$transaction(async tx => {
        await lockViews(tx, userId)
        const existing = await tx.crmSavedView.findFirst({ where: { id, userId }, select: publicView })
        if (existing) {
          const saved = normalizeView(existing)
          if (saved.name !== body.name || saved.mode !== body.mode || JSON.stringify(saved.criteria) !== JSON.stringify(body.criteria)) throw new ConflictError('CRM_VIEW_REUSED', 'Esta visão já existe com outros critérios.')
          return saved
        }
        const reused = await tx.crmSavedView.findUnique({ where: { id }, select: { id: true } })
        if (reused) throw new ConflictError('CRM_VIEW_REUSED', 'Este identificador está em uso.')
        await tx.crmSavedView.updateMany({ where: { userId, active: true }, data: { active: false } })
        const view = await tx.crmSavedView.create({ data: { id, userId, ...body, active: true }, select: publicView })
        return normalizeView(view)
      })
    } catch (error) { handleConflict(error) }
  })

  app.put('/admin/crm/views/:id', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id } = z.object({ id: uuid }).parse(req.params)
    const body = viewFields.parse(req.body)
    const userId = req.user!.id
    try {
      return await db.$transaction(async tx => {
        await lockViews(tx, userId)
        if (!await tx.crmSavedView.findFirst({ where: { id, userId }, select: { id: true } })) throw new NotFoundError('Visão')
        await tx.crmSavedView.updateMany({ where: { userId, active: true }, data: { active: false } })
        return normalizeView(await tx.crmSavedView.update({ where: { id }, data: { ...body, active: true }, select: publicView }))
      })
    } catch (error) { handleConflict(error) }
  })

  app.post('/admin/crm/views/activate', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id } = z.object({ id: uuid.nullable() }).strict().parse(req.body)
    const userId = req.user!.id
    return db.$transaction(async tx => {
      await lockViews(tx, userId)
      if (id && !await tx.crmSavedView.findFirst({ where: { id, userId }, select: { id: true } })) throw new NotFoundError('Visão')
      await tx.crmSavedView.updateMany({ where: { userId, active: true }, data: { active: false } })
      return id ? normalizeView(await tx.crmSavedView.update({ where: { id }, data: { active: true }, select: publicView })) : null
    })
  })

  app.delete('/admin/crm/views/:id', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id } = z.object({ id: uuid }).parse(req.params)
    const userId = req.user!.id
    return db.$transaction(async tx => {
      await lockViews(tx, userId)
      const deleted = await tx.crmSavedView.deleteMany({ where: { id, userId } })
      if (!deleted.count) throw new NotFoundError('Visão')
      return { ok: true }
    })
  })
}
