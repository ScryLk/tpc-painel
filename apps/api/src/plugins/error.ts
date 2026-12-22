import fp from 'fastify-plugin'
import type { FastifyError, FastifyPluginAsync } from 'fastify'
import { ZodError } from 'zod'

import { HttpError, ValidationError } from '../lib/errors.js'

const errorPlugin: FastifyPluginAsync = async (app) => {
  app.setErrorHandler<FastifyError>((err, request, reply) => {
    if (err instanceof ValidationError) {
      return reply.status(err.statusCode).send({
        error: { code: err.code, message: err.message, details: err.details ?? null },
      })
    }

    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({
        error: { code: err.code, message: err.message },
      })
    }

    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Revise os campos enviados.',
          details: err.flatten(),
        },
      })
    }

    if (err.validation) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: err.message,
          details: err.validation,
        },
      })
    }

    if (err.statusCode === 413 || err.statusCode === 415 || err.statusCode === 400) {
      const [code, message] = err.statusCode === 413
        ? ['PAYLOAD_TOO_LARGE', 'O conteúdo ultrapassa o tamanho permitido.']
        : err.statusCode === 415
          ? ['UNSUPPORTED_MEDIA_TYPE', 'Formato de conteúdo não aceito.']
          : ['VALIDATION_ERROR', 'Confira o formato dos dados enviados.']
      return reply.status(err.statusCode).send({ error: { code, message } })
    }

    request.log.error({ name: err.name, code: err.code, route: request.routeOptions.url }, 'unhandled error')
    return reply.status(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    })
  })
}

export default fp(errorPlugin, { name: 'error-handler' })
