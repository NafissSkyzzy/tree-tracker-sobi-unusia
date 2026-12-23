import type { BadgeShape, BadgeTone } from '@/components/ui'
import type { TreeStatus } from '@/types'

export type AdminLoadStatus = 'loading' | 'synced' | 'error'

export interface StatusBadgeMeta {
  label: string
  tone: BadgeTone
  shape: BadgeShape
}

export const TREE_STATUS_META: Readonly<Record<TreeStatus, StatusBadgeMeta>> = {
  verified: { label: 'Terverifikasi', tone: 'forest', shape: 'solid' },
  rejected: { label: 'Ditolak', tone: 'error', shape: 'dash' },
  pending: { label: 'Menunggu Pemeriksaan', tone: 'warning', shape: 'ring' },
}

export const ADMIN_LOAD_STATUS_META: Readonly<Record<AdminLoadStatus, StatusBadgeMeta>> = {
  loading: { label: 'Memuat...', tone: 'warning', shape: 'ring' },
  synced: { label: 'Tersinkronisasi', tone: 'forest', shape: 'solid' },
  error: { label: 'Gagal memuat', tone: 'error', shape: 'dash' },
}
