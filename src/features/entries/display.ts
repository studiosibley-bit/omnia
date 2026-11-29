import type { Field, FictionalDate } from '../../core/model/types'
import { plainText } from '../../core/mentions'
import { isOutline, preview } from '../../core/outline'

/** A short human-readable version of a field value, or '' if it's empty. */
export function displayValue(field: Field): string {
  const v = field.value
  switch (field.kind) {
    case 'checkbox':
      return v === true ? 'Yes' : ''
    case 'tags':
      return Array.isArray(v) ? v.join(', ') : ''
    case 'date':
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as FictionalDate).label : ''
    case 'number':
      return typeof v === 'number' ? v.toLocaleString() : ''
    case 'entityRef':
      return '' // shown via links, not stored on the field
    case 'outline':
      return isOutline(v) ? preview(v) : ''
    default:
      return typeof v === 'string' ? plainText(v).trim() : ''
  }
}

export function initials(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0]![0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]![0] ?? '') : ''
  return (first + last).toUpperCase()
}
