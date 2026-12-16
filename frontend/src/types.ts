export type StorageLocation = {
  label: string
  path: string
  available: boolean
}

export type StoredFile = {
  id: string
  fileName: string
  contentType: string
  size: number
  sha256: string
  createdAt: string
  replicas: number
  primaryStorage: StorageLocation
  replicaStorage: StorageLocation
}

export type UploadActivity = {
  id: string
  fileId: string
  fileName: string
  size: number
  completedAt: string
  status: 'COMPLETED' | string
  checksumStatus: 'VERIFIED' | 'UNVERIFIED' | string
  replicas: number
}

export type Dashboard = {
  totalFiles: number
  totalBytes: number
  fullyReplicatedFiles: number
  checksumsRecorded: number
  recentFiles: StoredFile[]
  recentActivity: UploadActivity[]
}

export type StorageNode = {
  id: string
  label: string
  path: string
  status: 'HEALTHY' | 'UNAVAILABLE' | string
  capacityBytes: number | null
  usedBytes: number | null
  freeBytes: number | null
  fileCount: number
  detail: string
}

export type StorageHealth = {
  totalFiles: number
  totalBytes: number
  fullyReplicatedFiles: number
  replicationStatus: 'HEALTHY' | 'DEGRADED' | string
  lastHealthCheck: string
  sameHost: boolean
  topologyNote: string
  primary: StorageNode
  replica: StorageNode
}

export type UploadProgress = {
  fileName: string
  percent: number
  message: string
}
