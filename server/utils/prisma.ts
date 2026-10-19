import { rawPrisma } from './prisma.unscoped'
import { SCOPED_MODELS, resolveScope, isInScope, type CentreScope } from './centre'

/**
 * The client every endpoint and service uses. It confines queries on the branch-scoped
 * models to the branches the current request may see.
 *
 * It injects a filter where it can and **throws where it cannot**, which is the whole
 * point: a forgotten branch filter becomes a loud 500 in development rather than one
 * branch's children quietly appearing on another branch's screen.
 *
 * It is a safety net, not the only defence. A `query` extension fires for the top-level
 * operation only — it does **not** see relation `include`/`select`, nested writes, or
 * `connect`/`connectOrCreate`. Those still need an explicit `centre_id` written at the
 * call site, which is why list endpoints filter explicitly as well.
 */

/** `where` is a unique selector here, so the filter is merged in rather than ANDed. */
const UNIQUE_OPS = new Set(['findUnique', 'findUniqueOrThrow', 'update', 'delete'])

const FILTERED_OPS = new Set([
  'findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany',
  'update', 'updateMany', 'delete', 'deleteMany', 'aggregate', 'groupBy', 'count', 'upsert',
])

const CREATE_OPS = new Set(['create', 'createMany', 'createManyAndReturn', 'upsert'])

function filterFor(scope: CentreScope & { kind: 'some' }) {
  return scope.ids.length === 1 ? scope.ids[0] : { in: scope.ids }
}

/** Stamp the branch onto one row's data, or refuse when there is no single answer. */
function stampCreate(data: any, scope: CentreScope, model: string) {
  if (data?.centre_id != null) {
    if (!isInScope(scope, Number(data.centre_id)))
      throw createError({ statusCode: 403, message: 'That belongs to another branch.' })
    return data
  }
  if (scope.kind === 'some' && scope.ids.length === 1)
    return { ...data, centre_id: scope.ids[0] }

  throw new Error(
    `Creating a ${model} needs an explicit centre_id: this request covers ` +
    `${scope.kind === 'all' ? 'every branch' : `${scope.ids.length} branches`}, ` +
    'so which one it belongs to cannot be guessed.',
  )
}

export const prisma = rawPrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }: any) {
        if (!model || !SCOPED_MODELS.has(model)) return query(args)

        const event = useEvent()
        if (!event)
          throw new Error(
            `A ${model} query ran outside a request, so the branch it belongs to is ` +
            'unknown. Pass the scope in, or use allCentres(reason) if it is deliberately ' +
            'cross-branch.',
          )

        const scope = await resolveScope(event)
        const next = { ...args }

        // Creates still need a branch stamped on even for a super admin.
        if (CREATE_OPS.has(operation)) {
          if (operation === 'upsert') {
            next.create = stampCreate(next.create, scope, model)
          } else if (Array.isArray(next.data)) {
            next.data = next.data.map((d: any) => stampCreate(d, scope, model))
          } else {
            next.data = stampCreate(next.data, scope, model)
          }
        }

        // A super admin reads across every branch, so there is nothing to narrow.
        if (scope.kind === 'all') return query(next)

        if (FILTERED_OPS.has(operation)) {
          const f = { centre_id: filterFor(scope) }
          next.where = UNIQUE_OPS.has(operation) || operation === 'upsert'
            ? { ...next.where, ...f }
            : next.where ? { AND: [next.where, f] } : f
        }

        return query(next)
      },
    },
  },
})
