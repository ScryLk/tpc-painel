import { randomUUID } from 'node:crypto'
import Fastify from 'fastify'
import { PrismaClient, Role } from '@tpc/db'
import { describe, expect, it, vi } from 'vitest'
import errorPlugin from '../../plugins/error.js'
import { ForbiddenError } from '../../lib/errors.js'
import { sendNextAlert } from '../../lib/crm-alerts.js'
import { crmRoutes } from './crm.js'
import { crmOverview } from './crm-overview.js'

// Banco dedicado de testes, com schema descartável e sem acesso ao provedor de mensagens.
const url = process.env.CRM_TEST_URL
describe.skipIf(!url)('Oficina e aprovações com PostgreSQL', () => {
  it('isola os perfis, preserva versões, recusa conflito e registra uma única notificação', async () => {
    if (!url || !new URL(url).searchParams.get('schema')?.startsWith('crm_qa_'))
      throw Error('Use um schema exclusivo de testes')
    vi.stubEnv('CRM_WHATSAPP_ENABLED', 'false')
    const db = new PrismaClient({ datasourceUrl: url })
    const app = Fastify()
    const user = async (role: Role) =>
      db.user.create({
        data: { role, name: 'QA', clerkId: randomUUID(), email: randomUUID() + '@example.invalid' },
      })
    const admin = await user('ADMIN'),
      thomas = await user('STAFF'),
      secretary = await user('STAFF'),
      other = await user('STAFF'),
      client = await user('CUSTOMER')
    let actor = client
    app.decorate('prisma', db)
    app.decorate('requireRole', () => async (req) => {
      if (actor.role === 'CUSTOMER') throw new ForbiddenError()
      req.user = actor
    })
    await app.register(errorPlugin)
    await app.register(crmRoutes)
    const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, payload?: object) =>
      app.inject({ method, url: '/admin/crm' + path, payload })
    try {
      expect((await call('GET', '')).statusCode).toBe(403)
      expect((await call('POST', '/board', {})).statusCode).toBe(403)
      expect((await call('GET', '/reminders')).statusCode).toBe(403)
      expect((await call('GET', '/overview')).statusCode).toBe(403)
      expect((await call('GET', '/worklist?task=approval')).statusCode).toBe(403)
      const lookup = (plate: string) => call('POST', '/plate-lookup', { plate })
      const byPhone = (phone: string, offset = 0) => call('POST', '/phone-lookup', { phone, offset })
      const byEmail = (email: string, offset = 0) => call('POST', '/email-lookup', { email, offset })
      const byName = (name: string) => call('POST', '/name-search', { name })
      const byCustomer = (customer: object, offset = 0) =>
        call('POST', '/customer-lookup', { customer, offset })
      expect((await byName('QA')).statusCode).toBe(403)
      expect((await byCustomer({})).statusCode).toBe(403)
      expect((await byEmail(client.email)).statusCode).toBe(403)
      expect((await byPhone('55912345678')).statusCode).toBe(403)
      expect((await lookup('ABC1234')).statusCode).toBe(403)
      actor = other
      expect((await call('GET', '/overview?period=other')).statusCode).toBe(400)
      expect((await call('GET', '/worklist?task=all')).statusCode).toBe(400)
      const empty = await call('GET', '/overview?period=30d')
      expect(empty.statusCode, empty.body).toBe(200)
      expect(empty.headers['cache-control']).toContain('no-store')
      expect(empty.json().series).toHaveLength(30)
      expect(empty.json().workshop.visits).toEqual([])
      // Meia-noite da oficina em uma virada de mês.
      await db.lead.createMany({
        data: ['2024-03-01T02:59:59Z', '2024-03-01T03:00:00Z'].map(createdAt => ({
          name: 'QA', email: 'qa@example.invalid', message: 'Mensagem', createdAt: new Date(createdAt),
        })),
      })
      const march = await crmOverview(db, 'month', new Date('2024-03-01T20:00:00Z'))
      expect(march.series).toMatchObject([{
        day: '2024-03-01', previousDay: '2024-02-29', current: { leads: 1 }, previous: { leads: 1 },
      }])
      expect(march.pending.leads).toBe(2)
      expect((await byName(' a ')).statusCode).toBe(400)
      expect((await byName('%_')).json().matches).toEqual([])
      expect((await byName('QA')).json().matches).toHaveLength(1)
      for (const invalid of ['', 'abc', 'a@', 'a@b', 'a@b.c', 'ab cd@tpc.com']) {
        expect((await byEmail(invalid)).statusCode).toBe(400)
      }
      expect((await byEmail(admin.email)).json().matches).toEqual([])
      expect((await byEmail(client.email, -1)).statusCode).toBe(400)
      for (const partial of ['', '55', '+55 (55) 91234-567', 'invalid']) {
        expect((await byPhone(partial)).statusCode).toBe(400)
      }
      expect((await lookup('ABC123')).statusCode).toBe(400)
      const team = {
        revision: (await call('GET', '/team')).json().revision,
        thomasId: thomas.id,
        secretaryIds: [secretary.id],
      }
      expect((await call('PUT', '/team', team)).statusCode).toBe(403)
      actor = admin
      expect((await call('PUT', '/team', team)).statusCode).toBe(200)
      actor = thomas
      const id = randomUUID()
      const data = {
        id,
        client: 'QA',
        brand: 'Volkswagen',
        model: 'Golf GTI',
        year: 2018,
        service: 'Diagnóstico',
        notes: '',
        assigneeId: thomas.id,
      }
      for (let i = 0; i < 2; i++) expect((await call('POST', '', data)).json().id).toBe(id)
      expect((await call('GET', '/' + id)).json()).toMatchObject({
        email: null, phone: null, brand: 'Volkswagen', model: 'Golf GTI', year: 2018,
        vehicle: 'Volkswagen Golf GTI 2018', plate: null,
      })
      for (const [plate, expected] of [
        ['abc-1234', 'ABC1234'],
        ['ABC1234', 'ABC1234'],
        ['abc1d23', 'ABC1D23'],
        ['  ', null],
        [null, null],
      ]) {
        const key = randomUUID()
        expect((await call('POST', '', { ...data, id: key, plate })).statusCode).toBe(200)
        expect((await call('GET', '/' + key)).json().plate).toBe(expected)
      }
      for (const plate of ['ABC123', 'ABC12345', '123ABCD', 'AAA1D2Z', 'ABC!1234']) {
        expect((await call('POST', '', { ...data, id: randomUUID(), plate })).statusCode).toBe(400)
      }
      const result = await lookup('abc-1234')
      expect(result.headers['cache-control']).toContain('no-store')
      expect(result.json()).toEqual({
        matches: [{ source: 'CRM', client: 'QA', email: null, phone: null,
          brand: 'Volkswagen', model: 'Golf GTI', year: 2018 }],
        truncated: false,
      })
      const vehicle = { brand: 'Subaru', model: 'WRX', year: 2020 }
      const car = await db.car.create({
        data: { ...vehicle, motorType: 'turbo', plate: 'QAX1D23', userId: client.id, isActive: false },
      })
      expect((await lookup('qax1d23')).json().matches).toEqual([
        { source: 'Garagem', ...vehicle, client: client.name, email: client.email, phone: null },
      ])
      await db.user.update({ where: { id: client.id }, data: { phone: '55912345678' } })
      const byNumber = await byPhone('+55 (55) 91234-5678')
      expect(byNumber.headers['cache-control']).toContain('no-store')
      expect(byNumber.json()).toEqual({
        matches: [{ source: 'Garagem', ...vehicle, plate: 'QAX1D23', client: client.name,
          email: client.email, phone: '+5555912345678' }],
        truncated: false,
      })
      expect((await byPhone('11912345678')).json().matches).toEqual([])
      const emailResult = await byEmail(' ' + client.email.toUpperCase() + ' ')
      expect(emailResult.headers['cache-control']).toContain('no-store')
      expect(emailResult.json()).toEqual({
        matches: [{ source: 'Garagem', ...vehicle, plate: 'QAX1D23', client: client.name,
          email: client.email, phone: '55912345678' }],
        truncated: false,
      })
      expect((await byEmail('a' + client.email)).json().matches).toEqual([])
      await db.user.update({ where: { id: client.id }, data: { pendingDeletion: true } })
      expect((await byEmail(client.email)).json().matches).toEqual([])
      expect((await byPhone('5555912345678')).json().matches).toEqual([])
      expect((await lookup('QAX1D23')).json().matches).toEqual([])
      expect((await byName('QA')).json().matches.every((m: { email: string }) => !m.email)).toBe(true)
      await db.user.update({ where: { id: client.id }, data: { pendingDeletion: false } })
      await db.car.update({ where: { id: car.id }, data: { plate: 'ABC1234' } })
      expect((await lookup('ABC1234')).json().matches).toHaveLength(2)
      await db.car.update({ where: { id: car.id }, data: { deletedAt: new Date() } })
      expect((await byPhone('55912345678')).json().matches).toMatchObject([
        { client: client.name, plate: null, brand: null },
      ])
      await db.car.createMany({
        data: ['FON1234', 'FON1A23'].map((plate) => ({
          ...vehicle, motorType: 'turbo', plate, userId: client.id,
        })),
      })
      for (const phone of ['+55 (55) 91234-5678', '5555912345678']) {
        const saved = await call('POST', '', {
          ...data, ...vehicle, id: randomUUID(), email: client.email, phone, plate: 'FON1234',
        })
        expect(saved.statusCode).toBe(200)
      }
      const names = await byName('qa')
      expect(names.headers['cache-control']).toContain('no-store')
      const profile = { client: 'QA', phone: '+5555912345678', email: client.email, dealId: null }
      expect(names.json().matches.filter((m: { email: string }) => m.email)).toEqual([
        { ...profile, hint: null },
      ])
      const cars = (await byCustomer(profile)).json().matches
      expect(cars.map((m: { plate: string }) => m.plate).sort()).toEqual(['FON1234', 'FON1A23'])
      expect((await byCustomer(profile, 1)).json().matches).toHaveLength(1)
      const unnamed = names.json().matches.find((m: { hint: string }) => m.hint?.includes('ABC1234'))
      expect((await byCustomer({ ...profile, email: null, phone: null, dealId: unnamed.dealId }))
        .json().matches).toMatchObject([{ plate: 'ABC1234' }])
      expect((await byCustomer({ ...profile, email: null, phone: null,
        client: 'Outro nome', dealId: unnamed.dealId })).json().matches).toEqual([])
      for (const email of ['first@example.invalid', 'second@example.invalid']) {
        expect((await call('POST', '', {
          ...data, id: randomUUID(), client: 'José Gonçalves', email, phone: '11977778888',
        })).statusCode).toBe(200)
      }
      const sameName = (await byName('jose GONC')).json().matches
      expect(sameName).toHaveLength(2)
      expect((await byName('gonç')).json().matches).toEqual(sameName)
      expect((await byCustomer({ client: 'José Gonçalves', email: 'first@example.invalid',
        phone: '+5511977778888', dealId: null })).json().matches).toMatchObject([
        { email: 'first@example.invalid' },
      ])
      const fleet = (await byPhone('55912345678')).json().matches
      expect(fleet.map((item: { plate: string }) => item.plate).sort()).toEqual(['FON1234', 'FON1A23'])
      expect((await byPhone('55912345678', 1)).json().matches).toHaveLength(1)
      const emailFleet = (await byEmail(client.email)).json().matches
      expect(emailFleet.map((m: {plate: string}) => m.plate).sort()).toEqual(['FON1234', 'FON1A23'])
      expect((await byEmail(client.email, 1)).json().matches).toHaveLength(1)
      expect((await call('POST', '', { ...data, id: randomUUID(), email: client.email,
        client: 'Outro cliente', plate: 'TPC9A99' })).statusCode).toBe(200)
      const shared = (await byEmail(client.email)).json().matches
      expect(shared).toHaveLength(3)
      expect(shared).toContainEqual(expect.objectContaining({
        client: 'Outro cliente', source: 'CRM', phone: null, plate: 'TPC9A99',
      }))
      expect((await call('POST', '', { ...data, id: randomUUID(), client: 'Outro cliente',
        phone: '(55) 91234-5678' })).statusCode).toBe(200)
      expect((await byPhone('55912345678')).json().matches).toHaveLength(3)
      expect((await lookup('ABC1234')).json().matches).toHaveLength(1)
      for (const invalid of [{ brand: ' ' }, { model: '' }, { year: 1979 }, { year: null }, { year: new Date().getFullYear() + 2 }]) {
        expect((await call('POST', '', { ...data, id: randomUUID(), ...invalid })).statusCode).toBe(400)
      }
      const email = 'qa@example.invalid'
      const phone = '(55) 90000-0000'
      for (const contacts of [
        { email: '', phone: '  ' },
        { email, phone: null },
        { email: null, phone },
        { email, phone },
      ]) {
        const key = randomUUID()
        const result = await call('POST', '', { ...data, id: key, ...contacts })
        expect(result.statusCode).toBe(200)
        expect((await call('GET', '/' + key)).json()).toMatchObject({
          email: contacts.email || null,
          phone: contacts.phone?.trim() || null,
        })
      }
      for (const invalid of [{ email: 'inválido' }, { phone: '123' }]) {
        expect((await call('POST', '', { ...data, id: randomUUID(), ...invalid })).statusCode).toBe(400)
      }
      let version = 1
      const act = async (action: string, fields: object = {}, status = 200) => {
        const r = await call('POST', '/' + id + '/actions', { version, action, ...fields })
        expect(r.statusCode, r.body).toBe(status)
        if (status === 200) version++
      }
      await act('request', { assigneeId: secretary.id, notes: '' })
      actor = secretary
      const quote = { priceCents: 40000, discountCents: 0, special: false, scope: 'Teste' }
      await act('quote', quote)
      await act('sent')
      await act('quote', { ...quote, discountCents: 100 })
      await act('sent', {}, 422)
      await act('approve', {}, 403)
      actor = thomas
      await act('approve')
      actor = secretary
      await act('quote', { ...quote, special: true, discountCents: 500 })
      await act('sent', {}, 422)
      await act('report', { reason: 'curta', confirmed: true }, 400)
      const report = { reason: 'Permissão confirmada por telefone.', confirmed: true }
      actor = other
      await act('report', report, 403)
      actor = secretary
      const results = await Promise.all(
        [1, 2].map(() =>
          call('POST', '/' + id + '/actions', { ...report, version, action: 'report' }),
        ),
      )
      expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
      version++
      const current = (await call('GET', '/' + id)).json()
      expect(current.quotes.map((q: { approval: string }) => q.approval)).toEqual([
        'REPORTED',
        'DIRECT',
        'STANDARD',
      ])
      const pending = current.events.find((event: { action: string }) => event.action === 'quote')
      expect(pending.detail).toBe('Orçamento v3 · Aguardando aprovação')
      const oldText = 'Orçamento v3 · aguarda aprovação do Thomas'
      await db.crmEvent.update({ where: { id: pending.id }, data: { detail: oldText } })
      const history = (await call('GET', '/' + id)).json().events
      expect(history).toContainEqual(expect.objectContaining({ id: pending.id, detail: pending.detail }))
      expect(history).toContainEqual(expect.objectContaining({ detail: 'Aprovação direta · v2' }))
      expect((await db.crmEvent.findUniqueOrThrow({ where: { id: pending.id } })).detail).toBe(oldText)
      expect(current.quotes[0].decisionById).toBe(secretary.id)
      expect(current.quotes[0].alert.state).toBe('QUEUED')
      const send = vi.fn(
        async () => new Response(JSON.stringify({ messages: [{ id: 'wamid.test' }] })),
      )
      await sendNextAlert(db, send)
      expect(send).not.toHaveBeenCalled()
      for (const [key, val] of Object.entries({
        CRM_WHATSAPP_ENABLED: 'true',
        CRM_WHATSAPP_VERSION: 'v1.0',
        CRM_WHATSAPP_PHONE_NUMBER_ID: '321',
        CRM_WHATSAPP_TEMPLATE: 'test',
        CRM_WHATSAPP_THOMAS_TO: '5555000000000',
        WHATSAPP_API_KEY: 'test',
      }))
        vi.stubEnv(key, val)
      await Promise.all([sendNextAlert(db, send), sendNextAlert(db, send)])
      expect(send).toHaveBeenCalledTimes(1)
      expect((await call('GET', '/' + id)).json().quotes[0].alert.state).toBe('ACCEPTED')
      await act('sent')
      await act('won', { confirmed: true })
      const day = (await call('GET', '/team')).json().today
      const specialId = randomUUID()
      expect(
        (
          await call('POST', '', {
            ...data,
            id: specialId,
            service: 'Serviço especial',
            plannedDay: day,
            plannedTime: '09:00',
          })
        ).statusCode,
      ).toBe(200)
      expect(
        (
          await call('POST', '/' + specialId + '/actions', {
            version: 1,
            action: 'quote',
            ...quote,
          })
        ).statusCode,
      ).toBe(200)
      const special = (await call('GET', '/' + specialId)).json()
      expect(special.quotes[0].approval).toBe('PENDING')
      expect(special.appointment.time).toBe('09:00')
      await act('schedule', { day, time: null, technicianId: null })
      await act('start', { technicianId: other.id }, 422)
      await act('arrive')
      await act('priority', { reason: 'Atendimento prioritário' })
      expect((await call('PUT', '/agenda', { day, priority: true })).statusCode).toBe(200)
      const agenda = (await call('GET', '/agenda?day=' + day)).json()
      expect(agenda.priority).toBe(true)
      expect(
        agenda.items.find((x: { id: string }) => x.id === id).appointment.priorityReason,
      ).toBeTruthy()
      const dashboard = (await call('GET', '/overview?period=7d')).json()
      expect(dashboard.series).toHaveLength(7)
      expect(dashboard.series.at(-1)).toMatchObject({
        day, current: { quotes: 2, won: 1, amount: 39500 },
      })
      expect(dashboard.stages.QUOTE).toBe(1)
      expect(dashboard.pending).toMatchObject({ approval: 1, send: 0, follow: 0 })
      expect(dashboard.workshop.visits[0]).toMatchObject({ id, priority: true, status: 'queue' })
      expect((await call('GET', '/worklist?task=approval')).json().items).toMatchObject([
        { id: specialId },
      ])
      await act('start', { technicianId: other.id })
      await act('finish')
      await act('finish', {}, 422)
      expect((await call('GET', '/' + id)).json().events).toHaveLength(version)
      // O funil precisa encontrar oportunidades além da primeira página e
      // manter contadores e critérios de busca iguais em todas as etapas.
      const seed = {
        client: 'Luís Sprint', vehicle: 'Audi A3 2021', service: 'Diagnóstico',
        brand: 'Audi', model: 'A3', year: 2021, notes: '', ownerId: thomas.id,
        assigneeId: secretary.id, phone: '55912345678', plate: 'SPR1234',
      }
      const firstId = randomUUID()
      const firstDeal = await db.crmDeal.create({ data: { ...seed, id: firstId, stage: 'QUALIFY' } })
      await db.crmDeal.createMany({
        data: Array.from({ length: 76 }, (_, index) => ({
          ...seed, stage: 'QUALIFY',
          assigneeId: index % 2 === 0 ? secretary.id : thomas.id,
          plate: index === 0 ? 'SPR1234' : null,
        })),
      })
      const getBoard = async (payload: object) => {
        const response = await call('POST', '/board', payload)
        expect(response.statusCode, response.body).toBe(200)
        expect(response.headers['cache-control']).toContain('no-store')
        return response.json()
      }
      const firstPage = await getBoard({ query: 'Luis Sprint' })
      expect(firstPage.counts.QUALIFY).toBe(77)
      expect(firstPage.items).toHaveLength(12)
      expect(firstPage.items.some((row: { id: string }) => row.id === firstId)).toBe(false)
      const ids = new Set(firstPage.items.map((row: { id: string }) => row.id))
      let cursor = firstPage.next.QUALIFY
      while (cursor) {
        const page = await getBoard({ query: 'Luis Sprint', stage: 'QUALIFY', cursor })
        for (const row of page.items) {
          expect(ids.has(row.id)).toBe(false)
          ids.add(row.id)
        }
        cursor = page.next.QUALIFY
      }
      expect(ids.size).toBe(77)
      expect(ids.has(firstId)).toBe(true)
      const reference = await getBoard({ query: 'TPC-' + String(firstDeal.number).padStart(6, '0') })
      expect(reference.items.map((row: { id: string }) => row.id)).toEqual([firstId])
      expect(reference.exactId).toBe(firstId)
      expect((await getBoard({ query: String(firstDeal.number) })).items[0].id).toBe(firstId)
      const plateResult = await getBoard({ query: 'SPR-1234' })
      expect(plateResult.counts.QUALIFY).toBe(2)
      expect((await getBoard({ query: 'spr1234' })).items).toEqual(plateResult.items)
      expect((await getBoard({ query: '+55 (55) 91234-5678' })).counts.QUALIFY).toBeGreaterThanOrEqual(77)
      expect((await getBoard({ query: 'Audi A3' })).counts.QUALIFY).toBeGreaterThanOrEqual(77)
      expect((await getBoard({ query: 'Luis Sprint', filter: 'mine' })).counts.QUALIFY).toBe(39)
      expect((await getBoard({ filter: 'approval' })).counts.QUOTE).toBe(1)
      expect((await getBoard({ query: 'inexistente%_' })).items).toEqual([])
      // Sprint 2: prazos persistentes, filas exclusivas e lembretes por responsável.
      const taskAction = async (dealId: string, action: string, fields: object = {}, expected = 200) => {
        const record = await db.crmDeal.findUniqueOrThrow({ where: { id: dealId }, select: { version: true } })
        const response = await call('POST', '/' + dealId + '/actions', { version: record.version, action, ...fields })
        expect(response.statusCode, response.body).toBe(expected)
      }
      const overdueSchedule = { title: 'Ligar para o cliente', day: '2020-01-02', time: '09:00' }
      const futureSchedule = { title: 'Confirmar interesse', day: '2099-01-02', time: '14:00' }
      expect((await getBoard({ query: 'Luis Sprint', queue: 'missing' })).counts.QUALIFY).toBe(77)
      await taskAction(firstId, 'assign', { assigneeId: null })
      expect((await getBoard({ filter: 'unassigned', query: 'Luis Sprint' })).items.map((d: {id: string}) => d.id)).toEqual([firstId])
      await taskAction(firstId, 'assign', { assigneeId: secretary.id })
      await taskAction(firstId, 'task-plan', { assigneeId: secretary.id, schedule: overdueSchedule })
      const task = await db.crmTask.findFirstOrThrow({ where: { dealId: firstId, status: 'OPEN' } })
      // O fuso de São Paulo é aplicado também quando o prazo vem do servidor.
      expect(task.dueAt.toISOString()).toBe('2020-01-02T12:00:00.000Z')
      expect((await getBoard({ query: 'Luis Sprint', filter: 'mine', queue: 'overdue' })).items.map((d: {id: string}) => d.id)).toEqual([firstId])
      expect((await getBoard({ query: 'Luis Sprint', queue: 'today' })).items).toEqual([])
      expect((await getBoard({ query: 'Luis Sprint', queue: 'missing' })).counts.QUALIFY).toBe(76)
      await taskAction(firstId, 'task-plan', { assigneeId: secretary.id, schedule: overdueSchedule }, 422)
      const reminder = (await call('GET', '/reminders')).json()
      expect(reminder.unread).toBe(1)
      expect(reminder.items).toHaveLength(1)
      expect(reminder.items[0].id).toBe(task.id)
      actor = thomas
      expect((await call('GET', '/reminders')).json().unread).toBe(0)
      await call('POST', '/reminders/read', { id: task.id, revision: task.revision })
      actor = secretary
      expect((await call('GET', '/reminders')).json().unread).toBe(1)
      await call('POST', '/reminders/read', { id: task.id, revision: task.revision })
      await call('POST', '/reminders/read', { id: task.id, revision: task.revision })
      expect((await call('GET', '/reminders')).json()).toMatchObject({ unread: 0 })
      await taskAction(firstId, 'task-plan', { taskId: task.id, assigneeId: secretary.id, schedule: futureSchedule })
      const moved = await db.crmTask.findUniqueOrThrow({ where: { id: task.id } })
      expect(moved.originalDueAt).toEqual(task.dueAt)
      expect(moved.reminderReadAt).toBeNull()
      expect((await call('GET', '/reminders')).json().items).toEqual([])
      await taskAction(firstId, 'task-plan', { taskId: task.id, assigneeId: secretary.id, schedule: overdueSchedule })
      await call('POST', '/reminders/read', { id: task.id, revision: task.revision })
      expect((await call('GET', '/reminders')).json().unread).toBe(1)
      await taskAction(firstId, 'task-done', { taskId: task.id, result: 'Cliente pediu novo contato', next: futureSchedule })
      expect((await db.crmTask.findUniqueOrThrow({ where: { id: task.id } })).status).toBe('DONE')
      expect((await call('GET', '/reminders')).json().items).toEqual([])
      expect((await getBoard({ queue: 'future', query: 'Luis Sprint' })).items.map((d: {id: string}) => d.id)).toEqual([firstId])
      const nextTask = await db.crmTask.findFirstOrThrow({ where: { dealId: firstId, status: 'OPEN' } })
      await taskAction(firstId, 'lost', { reason: 'WITHDRAWAL', detail: 'Cliente desistiu' })
      expect((await db.crmTask.findUniqueOrThrow({ where: { id: nextTask.id } })).status).toBe('CANCELLED')
      expect((await getBoard({ queue: 'future', query: 'Luis Sprint' })).items).toEqual([])
      // Paginação cronológica global, com datas iguais e diferentes em etapas diferentes.
      const extraDeals = await db.crmDeal.findMany({ where: { client: 'Luís Sprint', stage: 'QUALIFY' }, orderBy: { number: 'asc' }, take: 35 })
      const date = new Date('2021-01-01T15:00:00Z')
      await db.crmTask.createMany({ data: extraDeals.map((d, i) => ({
        dealId: d.id, title: 'Retorno QA', dueAt: new Date(date.getTime() + Math.floor(i / 3) * 60000), originalDueAt: date,
      })) })
      await db.crmDeal.updateMany({ where: { id: { in: extraDeals.slice(0, 10).map(d => d.id) } }, data: { stage: 'EVALUATE' } })
      const queueFirst = await getBoard({ queue: 'overdue', query: 'Luis Sprint' })
      expect(queueFirst.items).toHaveLength(30)
      expect(queueFirst.counts.QUALIFY + queueFirst.counts.EVALUATE).toBe(35)
      expect(queueFirst.nextQueue).toBeTruthy()
      const queueNext = await getBoard({ queue: 'overdue', query: 'Luis Sprint', cursor: queueFirst.nextQueue.number, cursorDue: queueFirst.nextQueue.dueAt })
      const queueAll = [...queueFirst.items, ...queueNext.items]
      expect(new Set(queueAll.map(d => d.id)).size).toBe(35)
      expect(queueAll.map(d => d.tasks[0].dueAt)).toEqual(queueAll.map(d => d.tasks[0].dueAt).sort())

      // Sprint 3: aprovação interna e resposta do cliente são independentes e versionadas.
      const commercialId = randomUUID()
      const commercial = await db.crmDeal.create({ data: { ...seed, client: 'QA ciclo comercial', id: commercialId } })
      const query = 'TPC-' + String(commercial.number).padStart(6, '0')
      const currentQuote = async () => db.crmQuote.findFirstOrThrow({ where: { dealId: commercialId }, orderBy: { revision: 'desc' } })
      const quoteData = { ...quote, validUntil: day }
      await taskAction(commercialId, 'quote', quoteData)
      expect(await currentQuote()).toMatchObject({ approval: 'STANDARD', state: 'DRAFT', sentAt: null, acceptedAt: null })
      expect((await getBoard({ query, quoteStatus: 'DRAFT', approvalStatus: 'standard' })).amounts.QUOTE).toBe(40000)
      await taskAction(commercialId, 'won', { confirmed: true }, 422)
      await taskAction(commercialId, 'sent')
      expect(await currentQuote()).toMatchObject({ state: 'SENT', sentAt: expect.any(Date), acceptedAt: null })
      expect((await getBoard({ query, quoteStatus: 'SENT', minCents: 40000, maxCents: 40000 })).counts.SENT).toBe(1)
      expect((await getBoard({ query, minCents: 40001 })).items).toEqual([])
      await taskAction(commercialId, 'won', { confirmed: true })
      const accepted = await currentQuote()
      expect(accepted).toMatchObject({ state: 'ACCEPTED', acceptedAt: expect.any(Date) })
      expect((await getBoard({ query, quoteStatus: 'ACCEPTED' })).amounts.WON).toBe(40000)
      const staleVersion = (await db.crmDeal.findUniqueOrThrow({ where: { id: commercialId } })).version
      await taskAction(commercialId, 'quote', { ...quoteData, priceCents: 50000, discountCents: 1000 })
      expect(await currentQuote()).toMatchObject({ revision: 2, state: 'DRAFT', approval: 'PENDING', acceptedAt: null })
      expect(await db.crmQuote.findUniqueOrThrow({ where: { id: accepted.id } })).toMatchObject({ state: 'SUPERSEDED', acceptedAt: accepted.acceptedAt, supersededAt: expect.any(Date) })
      expect((await getBoard({ query })).amounts.QUOTE).toBe(49000)
      expect((await call('POST', '/' + commercialId + '/actions', { version: staleVersion, action: 'won', confirmed: true })).statusCode).toBe(409)
      await taskAction(commercialId, 'sent', {}, 422)
      actor = thomas
      await taskAction(commercialId, 'approve')
      actor = secretary
      await taskAction(commercialId, 'sent')
      await taskAction(commercialId, 'decline-quote', { reason: 'Preço fora do orçamento' })
      expect(await currentQuote()).toMatchObject({ state: 'DECLINED', declinedAt: expect.any(Date), declineReason: 'Preço fora do orçamento' })
      expect((await getBoard({ query, quoteStatus: 'DECLINED' })).amounts.NEGOTIATE).toBe(0)
      await taskAction(commercialId, 'won', { confirmed: true }, 422)
      await taskAction(commercialId, 'quote', { ...quoteData, validUntil: '2020-01-01' }, 422)
      await taskAction(commercialId, 'quote', quoteData)
      await taskAction(commercialId, 'sent')
      const expiring = await currentQuote()
      await db.crmQuote.update({ where: { id: expiring.id }, data: { validUntil: '2020-01-01' } })
      await taskAction(commercialId, 'won', { confirmed: true }, 422)
      expect((await getBoard({ query, quoteStatus: 'EXPIRED' })).counts.SENT).toBe(1)
      expect((await getBoard({ query })).amounts.SENT).toBe(0)
      // A aprovação histórica sem autoria não habilita aceite ou agendamento.
      await db.crmQuote.update({ where: { id: expiring.id }, data: { state: 'REVIEW', approval: 'DIRECT', validUntil: null, decisionById: null, decidedAt: null } })
      expect((await getBoard({ query, quoteStatus: 'REVIEW', approvalStatus: 'review' })).items).toHaveLength(1)
      await taskAction(commercialId, 'schedule', { day, time: '09:00', technicianId: null }, 422)
      await taskAction(commercialId, 'review-quote', { decision: 'ACCEPTED', reason: 'Histórico sem prova da autorização', confirmed: true }, 422)
      expect(await db.crmAppointment.findUnique({ where: { dealId: commercialId } })).toBeNull()
      await taskAction(commercialId, 'quote', quoteData)
      await taskAction(commercialId, 'sent')
      await taskAction(commercialId, 'lost', { reason: 'OTHER' }, 422)
      await taskAction(commercialId, 'lost', { reason: 'NO_SLOT', detail: 'Cliente sem disponibilidade' })
      const loss = await db.crmEvent.findFirstOrThrow({ where: { dealId: commercialId, action: 'lost' } })
      expect(loss).toMatchObject({ lossReason: 'NO_SLOT', previousStage: 'SENT', actorId: secretary.id, createdAt: expect.any(Date) })
      expect((await getBoard({ query, lossReason: 'NO_SLOT' })).counts.LOST).toBe(1)
      expect((await getBoard({ query, lossReason: 'PRICE' })).items).toEqual([])
      await taskAction(commercialId, 'reopen', { reason: 'Cliente retornou para verificar horários' })
      expect((await db.crmDeal.findUniqueOrThrow({ where: { id: commercialId } })).stage).toBe('SENT')
      expect(await db.crmEvent.findUniqueOrThrow({ where: { id: loss.id } })).toEqual(loss)
      expect((await getBoard({ query, lossReason: 'NO_SLOT' })).items).toEqual([])
      expect((await getBoard({ query, quoteStatus: 'SENT' })).counts.SENT).toBe(1)

      // Sprint 4: modalidade, fila de reserva, conflito entre funcionários e retomada.
      const bookingDay = new Date(day + 'T12:00:00Z')
      bookingDay.setUTCDate(bookingDay.getUTCDate() + 1)
      const reservationDay = bookingDay.toISOString().slice(0, 10)
      const acceptedQuote = { ...quote, revision: 1, authorId: secretary.id, approval: 'STANDARD' as const, state: 'ACCEPTED' as const, acceptedAt: new Date(), sentAt: new Date() }
      const bookingDeal = (client: string, overrides: Record<string, unknown> = {}) => db.crmDeal.create({ data: {
        ...seed, client, stage: 'WON', quotes: { create: acceptedQuote }, ...overrides,
      } })
      const a = await bookingDeal('QA Agenda Sprint 4 A')
      const b = await bookingDeal('QA Agenda Sprint 4 B')
      const c = await bookingDeal('QA Agenda Sprint 4 C')
      const file = await bookingDeal('QA Agenda Sprint 4 Arquivo', { modality: 'FILE', fileStatus: 'WAITING_FILE' })
      const reviewDeal = await bookingDeal('QA Agenda Sprint 4 A conferir', { quotes: { create: { ...acceptedQuote, state: 'REVIEW', acceptedAt: null } } })
      const agendaQuery = 'QA Agenda Sprint 4'
      const readyPage = await getBoard({ query: agendaQuery, queue: 'ready' })
      expect(readyPage.items.map((item: { id: string }) => item.id)).toEqual([c.id, b.id, a.id])
      expect((await getBoard({ query: agendaQuery, queue: 'file-pending' })).items.map((item: { id: string }) => item.id)).toEqual([file.id])
      await taskAction(file.id, 'reserve', { day: reservationDay, time: '09:00', technicianId: secretary.id, durationMinutes: 60, status: 'PENDING' }, 422)
      await taskAction(file.id, 'arrive', {}, 422)
      await taskAction(reviewDeal.id, 'reserve', { day: reservationDay, time: '09:00', technicianId: secretary.id, durationMinutes: 60, status: 'CONFIRMED' }, 422)
      const reserve = (dealId: string, version: number, time: string | null, technicianId = secretary.id) => call('POST', '/' + dealId + '/actions', {
        action: 'reserve', version, day: reservationDay, time, technicianId, durationMinutes: 60, status: 'PENDING',
      })
      const availability = async (dealId: string, technicianId = secretary.id) => {
        const response = await call('GET', `/agenda/availability?day=${reservationDay}&dealId=${dealId}&technicianId=${technicianId}&durationMinutes=60`)
        expect(response.statusCode, response.body).toBe(200)
        return response.json()
      }
      expect((await availability(a.id)).available).toContain('09:00')
      const simultaneous = await Promise.all([reserve(a.id, a.version, '09:00'), reserve(b.id, b.version, '09:00')])
      expect(simultaneous.map(response => response.statusCode).sort()).toEqual([200, 409])
      expect(simultaneous.find(response => response.statusCode === 409)?.json().error.code).toBe('CRM_SLOT_TAKEN')
      const winner = simultaneous[0]!.statusCode === 200 ? a : b
      const loser = winner.id === a.id ? b : a
      expect((await db.crmAppointment.findUniqueOrThrow({ where: { dealId: winner.id } })).status).toBe('PENDING')
      expect((await db.crmDeal.findUniqueOrThrow({ where: { id: loser.id } })).version).toBe(loser.version)
      expect(await db.crmAppointment.findUnique({ where: { dealId: loser.id } })).toBeNull()
      expect((await availability(loser.id)).available).not.toContain('09:00')
      expect((await availability(loser.id)).available).not.toContain('09:30')
      expect((await availability(loser.id)).available).toContain('10:00')
      expect((await reserve(loser.id, loser.version, '09:30')).statusCode).toBe(409)
      expect((await reserve(loser.id, loser.version, '10:00')).statusCode).toBe(200)
      // Um técnico diferente pode utilizar o mesmo horário.
      expect((await reserve(c.id, c.version, '09:00', other.id)).statusCode).toBe(200)
      expect((await getBoard({ query: agendaQuery, queue: 'ready' })).items).toEqual([])
      await taskAction(winner.id, 'confirm-visit')
      expect((await db.crmAppointment.findUniqueOrThrow({ where: { dealId: winner.id } })).status).toBe('CONFIRMED')
      await taskAction(winner.id, 'confirm-visit', {}, 422)
      await taskAction(winner.id, 'cancel', { reason: 'Cliente pediu outro dia', keepInterest: true })
      expect((await db.crmAppointment.findUniqueOrThrow({ where: { dealId: winner.id } })).status).toBe('CANCELLED')
      expect((await getBoard({ query: agendaQuery, queue: 'ready' })).items.map((item: {id: string}) => item.id)).toEqual([winner.id])
      await taskAction(loser.id, 'cancel', { reason: 'Cliente desistiu do horário', keepInterest: false })
      expect((await getBoard({ query: agendaQuery, queue: 'ready' })).items.map((item: {id: string}) => item.id)).toEqual([winner.id])
      await taskAction(loser.id, 'resume-interest', { reason: 'Interesse confirmado no retorno' })
      expect((await getBoard({ query: agendaQuery, queue: 'ready' })).items).toHaveLength(2)
      await taskAction(winner.id, 'reserve', { day: reservationDay, time: null, technicianId: null, durationMinutes: 90, status: 'CONFIRMED' })
      expect(await db.crmAppointment.findUniqueOrThrow({ where: { dealId: winner.id } })).toMatchObject({ status: 'CONFIRMED', durationMinutes: 90, time: null, cancelledAt: null })
      expect(await db.crmAppointment.count({ where: { dealId: winner.id } })).toBe(1)
      const agenda4 = (await call('GET', '/agenda?day=' + reservationDay)).json()
      expect(agenda4.items.map((item: { id: string }) => item.id)).toEqual(expect.arrayContaining([winner.id, c.id]))
      expect(agenda4.items.map((item: { id: string }) => item.id)).not.toContain(loser.id)
      expect(agenda4.items.map((item: { id: string }) => item.id)).not.toContain(file.id)
      await taskAction(file.id, 'file-status', { status: 'ANALYSIS' }, 422)
      await taskAction(file.id, 'file-status', { status: 'RECEIVED' })
      await taskAction(file.id, 'file-status', { status: 'ANALYSIS' })
      await taskAction(file.id, 'file-status', { status: 'DELIVERED' })
      expect((await getBoard({ query: agendaQuery, modality: 'FILE', fileStatus: 'DELIVERED' })).items.map((item: { id: string }) => item.id)).toEqual([file.id])
      expect((await getBoard({ query: agendaQuery, queue: 'file-pending' })).items).toEqual([])
      const createdFileId = randomUUID()
      expect((await call('POST', '', { ...data, id: createdFileId, modality: 'FILE', plannedDay: reservationDay })).statusCode).toBe(422)
      expect((await call('POST', '', { ...data, id: createdFileId, modality: 'FILE' })).statusCode).toBe(200)
      expect(await db.crmDeal.findUniqueOrThrow({ where: { id: createdFileId } })).toMatchObject({ modality: 'FILE', fileStatus: 'WAITING_FILE' })
      expect(await db.crmAppointment.findUnique({ where: { dealId: file.id } })).toBeNull()

      // Sprint 5: histórico de atendimento, filas e visões individuais.
      const conversationDeal = await db.crmDeal.create({ data: { ...seed, client: 'QA Conversa Sprint 5', assigneeId: secretary.id } })
      const conversationPath = '/' + conversationDeal.id + '/conversation'
      const conversationQuery = 'QA Conversa Sprint 5'
      const message = (kind: string, channel = 'WHATSAPP', expectsReply = false, id = randomUUID()) =>
        ({ id, kind, channel, body: 'Registro fictício ' + kind, expectsReply })
      const record = async (payload: object, status = 200) => {
        const response = await call('POST', conversationPath + '/messages', payload)
        expect(response.statusCode, response.body).toBe(status)
        return response.json()
      }
      const conversation = async () => {
        const response = await call('GET', conversationPath)
        expect(response.statusCode, response.body).toBe(200)
        return response.json()
      }
      const queueIds = async (queue: string, waitHours = 0) =>
        (await getBoard({ query: conversationQuery, queue, waitHours })).items.map((item: { id: string }) => item.id)
      expect((await conversation()).summary.status).toBe('NONE')
      const inbound = message('INBOUND')
      await record(inbound)
      await record(inbound)
      expect((await conversation()).items).toHaveLength(1)
      await record({ ...inbound, body: 'Outro conteúdo' }, 409)
      const firstReply = (await conversation()).summary.since
      await record(message('NOTE', 'INTERNAL'))
      await record(message('AUTOMATIC'))
      await record(message('INBOUND'))
      expect((await conversation()).summary).toMatchObject({ status: 'REPLY', since: firstReply })
      expect(await queueIds('reply')).toEqual([conversationDeal.id])
      await record(message('HUMAN', 'EMAIL', true))
      expect(await queueIds('reply')).toEqual([])
      expect(await queueIds('waiting')).toEqual([conversationDeal.id])
      expect(await queueIds('waiting', 24)).toEqual([])
      const human = await db.crmMessage.findFirstOrThrow({ where: { dealId: conversationDeal.id, kind: 'HUMAN' } })
      // Move o conjunto anterior para reproduzir 48 horas corridas de espera.
      await db.crmMessage.updateMany({ where: { dealId: conversationDeal.id }, data: { createdAt: new Date(Date.now() - 49 * 3600000) } })
      await db.crmMessage.update({ where: { id: human.id }, data: { createdAt: new Date(Date.now() - 48.5 * 3600000) } })
      await record(message('NOTE', 'INTERNAL'))
      await record(message('AUTOMATIC'))
      expect(await queueIds('waiting', 48)).toEqual([conversationDeal.id])
      await record(message('INBOUND'))
      expect(await queueIds('waiting')).toEqual([])
      expect(await queueIds('reply')).toEqual([conversationDeal.id])
      const currentConversation = await conversation()
      expect((await call('POST', conversationPath + '/state', { version: currentConversation.version - 1, closed: true })).statusCode).toBe(409)
      expect((await call('POST', conversationPath + '/state', { version: currentConversation.version, closed: true })).statusCode).toBe(200)
      expect((await conversation()).summary.status).toBe('CLOSED')
      await record(message('INBOUND'))
      expect((await conversation()).summary.status).toBe('REPLY')
      await record(message('HUMAN'))
      expect((await conversation()).summary.status).toBe('ANSWERED')
      await record(message('NOTE', 'WHATSAPP'), 400)
      const sourceLead = await db.lead.create({ data: { name: 'QA Conversa Landing', email: 'qa@example.invalid', message: 'Solicitação fictícia' } })
      const sourceDeal = await db.crmDeal.create({ data: { ...seed, client: sourceLead.name, leadId: sourceLead.id, assigneeId: secretary.id } })
      const sourcePath = '/' + sourceDeal.id + '/conversation'
      const sourceHistory = (await call('GET', sourcePath)).json()
      expect(sourceHistory.summary.status).toBe('REPLY')
      expect(sourceHistory.items).toMatchObject([{ kind: 'INBOUND', channel: 'LANDING', body: 'Solicitação fictícia' }])
      await db.lead.update({ where: { id: sourceLead.id }, data: { repliedAt: new Date(), replyMessage: 'Resposta fictícia', repliedByUserId: secretary.id } })
      const sourceReplied = (await call('GET', sourcePath)).json()
      expect(sourceReplied.summary.status).toBe('ANSWERED')
      expect(sourceReplied.items).toHaveLength(2)

      expect((await call('GET', '/views')).json().views).toEqual([])
      const view = { id: randomUUID(), name: 'Minha fila', criteria: { query: conversationQuery, filter: 'mine', queue: 'reply', order: 'deadline', waitHours: 24 }, mode: 'list' }
      const createdView = await call('POST', '/views', view)
      expect(createdView.statusCode, createdView.body).toBe(200)
      expect(createdView.json()).toMatchObject({ id: view.id, criteria: view.criteria, mode: 'list', active: true })
      expect((await call('POST', '/views', view)).statusCode).toBe(200)
      await record(message('INBOUND'))
      const savedCriteria = (await call('GET', '/views')).json().views[0].criteria
      expect((await getBoard(savedCriteria)).items.map((item: { id: string }) => item.id)).toEqual([conversationDeal.id])
      actor = other
      expect((await call('GET', '/views')).json().views).toEqual([])
      expect((await call('POST', '/views/activate', { id: view.id })).statusCode).toBe(404)
      expect((await call('PUT', '/views/' + view.id, { name: 'Outra', criteria: {}, mode: 'kanban' })).statusCode).toBe(404)
      expect((await call('DELETE', '/views/' + view.id)).statusCode).toBe(404)
      actor = secretary
      const second = { ...view, id: randomUUID(), name: 'Quadro geral', mode: 'kanban', criteria: {} }
      expect((await call('POST', '/views', second)).statusCode).toBe(200)
      const restored = await call('POST', '/views/activate', { id: view.id })
      expect(restored.json()).toMatchObject({ criteria: savedCriteria, mode: 'list', active: true })
      expect((await call('GET', '/views')).json().views.filter((v: {active: boolean}) => v.active)).toHaveLength(1)
      expect((await call('DELETE', '/views/' + second.id)).statusCode).toBe(200)
      actor = client
      expect((await call('GET', '/views')).statusCode).toBe(403)
      expect((await call('GET', conversationPath)).statusCode).toBe(403)
      expect((await call('POST', '/board', savedCriteria)).statusCode).toBe(403)


    } finally {
      vi.unstubAllEnvs()
      await app.close()
      await db.$disconnect()
    }
  }, 40000)
})
