import { RequestError } from '@/utils/request'

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '-'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '-'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function getErrorStatus(error: unknown): number | null {
  return error instanceof RequestError ? error.status : null
}

export function getErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  if (error instanceof RequestError) {
    if (error.status === 429) {
      const body = error.body as { retryAfterMs?: number } | null
      if (body?.retryAfterMs && body.retryAfterMs > 0) {
        return `操作过于频繁，请 ${Math.ceil(body.retryAfterMs / 1000)} 秒后再试`
      }
      return error.message || '操作过于频繁，请稍后再试'
    }
    if (error.status === 401) return error.message || '登录已失效，请重新登录'
    if (error.status === 0) return '网络连接失败，请检查网络后重试'
    return error.message || fallback
  }
  if (error instanceof Error) return error.message || fallback
  return fallback
}
