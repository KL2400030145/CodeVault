import type { Dashboard, StoredFile, StorageHealth, UploadActivity } from './types'

const API = import.meta.env.VITE_API_URL || ''
export const MAX_FILE_SIZE = 500 * 1024 * 1024
const CHUNK_SIZE = 5 * 1024 * 1024

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}/api${path}`, init)
  if (!response.ok) {
    const body = await response.text()
    throw new Error(body.trim() || `Request failed (${response.status})`)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export function getFiles(query = '') {
  const suffix = query ? `?query=${encodeURIComponent(query)}` : ''
  return request<StoredFile[]>(`/files${suffix}`)
}

export function getFile(id: string) {
  return request<StoredFile>(`/files/${encodeURIComponent(id)}`)
}

export function getDashboard() {
  return request<Dashboard>('/dashboard')
}

export function getStorageHealth() {
  return request<StorageHealth>('/storage/health')
}

export function getActivity(query = '') {
  const suffix = query ? `?query=${encodeURIComponent(query)}` : ''
  return request<UploadActivity[]>(`/activity${suffix}`)
}

export async function uploadFile(
  file: File,
  onProgress: (percent: number, message: string) => void,
): Promise<void> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`${file.name} exceeds the 500 MiB upload limit.`)
  }

  const init = await request<{ uploadId: string }>('/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
    }),
  })

  const count = Math.max(1, Math.ceil(file.size / CHUNK_SIZE))
  for (let index = 0; index < count; index += 1) {
    const chunk = file.slice(index * CHUNK_SIZE, Math.min(file.size, (index + 1) * CHUNK_SIZE))
    const body = new FormData()
    body.append('chunk', chunk, 'chunk')
    let response: Response | undefined

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        response = await fetch(`${API}/api/uploads/${encodeURIComponent(init.uploadId)}/chunks/${index}`, {
          method: 'PUT',
          body,
        })
        if (response.ok || response.status < 500) break
      } catch (error) {
        if (attempt === 2) throw error
      }

      if (attempt < 2) await new Promise(resolve => window.setTimeout(resolve, 300 * (attempt + 1)))
    }

    if (!response?.ok) {
      const bodyText = response ? await response.text() : ''
      throw new Error(bodyText.trim() || `Chunk ${index + 1} could not be uploaded.`)
    }
    onProgress(Math.round(((index + 1) / count) * 90), `Uploading chunk ${index + 1} of ${count}`)
  }

  onProgress(94, 'Replicating and verifying file')
  await request<StoredFile>(`/uploads/${encodeURIComponent(init.uploadId)}/complete`, { method: 'POST' })
  onProgress(100, 'Upload complete · replicas verified')
}

export async function downloadFile(file: StoredFile): Promise<void> {
  const response = await fetch(`${API}/api/files/${encodeURIComponent(file.id)}/download`)
  if (!response.ok) {
    const message = await response.text()
    throw new Error(message.trim() || `Download failed (${response.status})`)
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function deleteFile(id: string) {
  return request<void>(`/files/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
