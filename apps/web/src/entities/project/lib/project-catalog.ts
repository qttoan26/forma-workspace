import { z } from 'zod'
import { memberSchema } from '@/entities/member/model/member'
import { projectSchema, type Project } from '../model/project'
import {
  projectCreateSchema,
  type ProjectCreateValues,
} from '../model/project-create'

export interface ProjectCatalogScope {
  accountId: string
  workspaceId: string
}

const recordSchema = z.object({
  recordId: z.string(),
  scope: z.string(),
  project: projectSchema,
  members: z.array(memberSchema).max(100).default([]),
})
type LocalProjectRecord = z.infer<typeof recordSchema>

export const localMemberInput = z.object({
  name: z.string().trim().min(1, 'Enter a member name.').max(100),
  role: z.string().trim().min(1, 'Enter a member role.').max(80),
})

const databaseName = 'forma-project-catalog'
const storeName = 'projects'
const changeEvent = 'forma:project-catalog-changed'
const channelName = 'forma-project-catalog-v1'

function scopeId(scope: ProjectCatalogScope) {
  if (!scope.accountId.trim() || !scope.workspaceId.trim())
    throw new Error('Project catalog scope is missing.')
  return JSON.stringify([
    import.meta.env.BASE_URL,
    scope.workspaceId,
    scope.accountId,
  ])
}

export async function readLocalProjects(
  scope: ProjectCatalogScope,
): Promise<Project[]> {
  return (await readLocalProjectRecords(scope)).map((record) => record.project)
}

export async function readLocalProject(
  scope: ProjectCatalogScope,
  projectId: string,
) {
  return (await readLocalProjectRecords(scope)).find(
    (record) => record.project.id === projectId,
  )
}

async function readLocalProjectRecords(
  scope: ProjectCatalogScope,
): Promise<LocalProjectRecord[]> {
  const key = scopeId(scope)
  const database = await openDatabase()
  try {
    const transaction = database.transaction(storeName, 'readonly')
    const request = transaction
      .objectStore(storeName)
      .index('scope')
      .getAll(key) as IDBRequest<unknown[]>
    return await new Promise((resolve, reject) => {
      let projects: LocalProjectRecord[] = []
      request.onsuccess = () => {
        try {
          projects = request.result.map((value) =>
            parseScopedRecord(value, scope, key),
          )
        } catch (error) {
          reject(
            error instanceof Error
              ? error
              : new Error('Project catalog could not be read.'),
          )
        }
      }
      transaction.oncomplete = () => resolve(projects)
      transaction.onerror = () =>
        reject(
          transaction.error ?? new Error('Project catalog could not be read.'),
        )
      transaction.onabort = () =>
        reject(
          transaction.error ??
            new Error('Project catalog read was interrupted.'),
        )
    })
  } finally {
    database.close()
  }
}

export async function createLocalProject(
  scope: ProjectCatalogScope,
  values: ProjectCreateValues,
  reservedKeys: string[],
): Promise<Project> {
  const key = scopeId(scope)
  const parsed = projectCreateSchema.parse(values)
  if (reservedKeys.includes(parsed.key))
    throw new Error('A project with this key already exists.')
  const project: Project = {
    ...parsed,
    id: `project-${crypto.randomUUID()}`,
    workspaceId: scope.workspaceId,
  }
  const database = await openDatabase()
  try {
    const transaction = database.transaction(storeName, 'readwrite')
    const write = transaction
      .objectStore(storeName)
      .add({ recordId: JSON.stringify([key, project.id]), scope: key, project })
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () =>
        reject(
          (write.error ?? transaction.error)?.name === 'ConstraintError'
            ? new Error('A project with this key already exists.')
            : (transaction.error ?? new Error('Project could not be saved.')),
        )
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Project save was interrupted.'))
    })
  } finally {
    database.close()
  }
  publishCatalogChange(key)
  return project
}

export async function updateLocalProject(
  scope: ProjectCatalogScope,
  expected: Project,
  metadata: Pick<ProjectCreateValues, 'name' | 'description'>,
): Promise<void> {
  const parsed = projectCreateSchema
    .pick({ name: true, description: true })
    .parse(metadata)
  if (expected.workspaceId !== scope.workspaceId)
    throw new Error('Project does not match the current workspace.')
  await mutateLocalProject(scope, expected.id, (record) => {
    if (
      record.project.key !== expected.key ||
      record.project.name !== expected.name ||
      record.project.description !== expected.description
    ) {
      throw new Error(
        'This project changed in another view. Close the editor and reopen the latest project.',
      )
    }
    return { ...record, project: { ...record.project, ...parsed } }
  })
}

export async function addLocalProjectMember(
  scope: ProjectCatalogScope,
  projectId: string,
  input: z.infer<typeof localMemberInput>,
): Promise<void> {
  const { name, role } = localMemberInput.parse(input)
  const initials = name
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  await mutateLocalProject(scope, projectId, (record) => {
    if (record.members.length >= 100)
      throw new Error('A project can have up to 100 local members.')
    if (
      record.members.some(
        (member) => member.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw new Error('A local member with that name already exists.')
    return {
      ...record,
      members: [
        ...record.members,
        { id: `local-member-${crypto.randomUUID()}`, name, role, initials },
      ],
    }
  })
}

async function mutateLocalProject(
  scope: ProjectCatalogScope,
  projectId: string,
  update: (record: LocalProjectRecord) => LocalProjectRecord,
): Promise<void> {
  const key = scopeId(scope)
  const recordId = JSON.stringify([key, projectId])
  const database = await openDatabase()
  try {
    const transaction = database.transaction(storeName, 'readwrite')
    const store = transaction.objectStore(storeName)
    const request: IDBRequest<unknown> = store.get(recordId)
    await new Promise<void>((resolve, reject) => {
      let failure: Error | undefined
      request.onsuccess = () => {
        try {
          const record = request.result
            ? parseScopedRecord(request.result, scope, key)
            : null
          if (!record || record.recordId !== recordId) {
            throw new Error('This local project is no longer available.')
          }
          store.put(update(record))
        } catch (error) {
          failure =
            error instanceof Error
              ? error
              : new Error('Project could not be saved.')
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve()
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Project could not be saved.'))
      transaction.onabort = () =>
        reject(
          failure ??
            transaction.error ??
            new Error('Project save was interrupted.'),
        )
    })
  } finally {
    database.close()
  }
  publishCatalogChange(key)
}

function parseScopedRecord(
  value: unknown,
  scope: ProjectCatalogScope,
  key: string,
) {
  const record = recordSchema.parse(value)
  if (
    record.scope !== key ||
    record.project.workspaceId !== scope.workspaceId ||
    new Set(record.members.map((member) => member.id)).size !==
      record.members.length ||
    record.recordId !== JSON.stringify([key, record.project.id])
  ) {
    throw new Error('Project catalog contains an invalid scope.')
  }
  return record
}

function publishCatalogChange(key: string) {
  window.dispatchEvent(new CustomEvent(changeEvent, { detail: key }))
  const channel = openChannel()
  channel?.postMessage(key)
  channel?.close()
}

export function subscribeProjectCatalog(
  scope: ProjectCatalogScope,
  onChange: () => void,
) {
  const key = scopeId(scope)
  const channel = openChannel()
  const onLocal = (event: Event) => {
    if ((event as CustomEvent<unknown>).detail === key) onChange()
  }
  if (channel)
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === key) onChange()
    }
  window.addEventListener(changeEvent, onLocal)
  window.addEventListener('focus', onChange)
  return () => {
    channel?.close()
    window.removeEventListener(changeEvent, onLocal)
    window.removeEventListener('focus', onChange)
  }
}

function openChannel() {
  try {
    return typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel(channelName)
  } catch {
    return null
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('Allow browser storage to load and save projects.'))
      return
    }
    const request = indexedDB.open(databaseName, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName, {
        keyPath: 'recordId',
      })
      store.createIndex('scope', 'scope')
      store.createIndex('scope-key', ['scope', 'project.key'], { unique: true })
    }
    request.onblocked = () => {
      blocked = true
      reject(
        new Error('Close other Forma tabs and try loading projects again.'),
      )
    }
    request.onerror = () =>
      reject(request.error ?? new Error('Project storage is unavailable.'))
    request.onsuccess = () => {
      if (blocked) {
        request.result.close()
        return
      }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}
