import type { CollectionSchema } from 'deepspace/schema'

/**
 * Server-only spend meter (see src/game/server/quota.ts). No role can read or
 * write it from the client; only server actions touch it.
 */
export const usageMeterSchema: CollectionSchema = {
  name: 'usage_meter',
  columns: [
    { name: 'userId', storage: 'text', interpretation: 'plain' },
    { name: 'day', storage: 'text', interpretation: 'plain' },
    { name: 'cases', storage: 'number', interpretation: 'plain' },
    { name: 'questions', storage: 'number', interpretation: 'plain' },
    { name: 'images', storage: 'number', interpretation: 'plain' },
    { name: 'speech', storage: 'number', interpretation: 'plain' },
    { name: 'verdicts', storage: 'number', interpretation: 'plain' },
  ],
  permissions: {
    viewer: { read: false, create: false, update: false, delete: false },
    member: { read: false, create: false, update: false, delete: false },
    admin: { read: true, create: false, update: false, delete: true },
  },
}
