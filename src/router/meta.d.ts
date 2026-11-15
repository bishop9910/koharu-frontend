import 'vue-router'
import type { Role } from '@/enums/role'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
    requiresRole?: Role
    title?: string
  }
}

export {}
