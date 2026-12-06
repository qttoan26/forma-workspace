import { ProjectPicker } from './project-picker'
import { projectContextHref } from '@/shared/workspace/project-context-href'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import type { DocumentReference } from '@/entities/document/model/document-reference'
import { getDocumentReferenceUrl } from '@/entities/document/lib/document-location'
import { useDocumentReferences } from '@/entities/document/lib/use-document-references'
import { DocumentReferenceForm } from '@/features/document-reference/ui/document-reference-form'
import { DocumentLibraryTable } from '@/widgets/document-library/document-library-table'
import { FileStackIcon, XIcon } from '@/shared/ui/workspace-icons'
import { Button } from '@/shared/ui'
import { Modal } from '@/shared/ui/modal/modal'
import { useWorkData } from './use-work-data'
import type { ProjectBoardData } from '@/pages/project-board/project-board-data-parser'
import './documents-workspace.css'

const appBaseUrl = import.meta.env.BASE_URL

export function DocumentsWorkspace({
  sectionId,
  projectId = 'project-1',
  accountId,
  onProjectChange,
}: {
  sectionId?: string | undefined
  projectId?: string | undefined
  accountId?: string | undefined
  onProjectChange?: ((id: string) => void) | undefined
}) {
  const { data, error, retry } = useWorkData(projectId, accountId)
  const picker = onProjectChange ? (
    <ProjectPicker
      projectId={projectId}
      projectName={data?.project.name}
      accountId={accountId}
      onChange={onProjectChange}
    />
  ) : null
  if (error)
    return (
      <>
        {picker}
        <section className="module-state-card" role="alert">
          <h2>Project context could not be loaded</h2>
          <p>Load the current project to register and link documents.</p>
          <Button onClick={retry}>Try again</Button>
        </section>
      </>
    )
  if (!data) return <p role="status">Loading document workspace…</p>
  return (
    <>
      {picker}
      <DocumentsWorkspaceContent
        key={data.project.id}
        data={data}
        sectionId={sectionId}
      />
    </>
  )
}

export function DocumentsWorkspaceContent({
  data,
  sectionId,
}: {
  data: ProjectBoardData
  sectionId?: string | undefined
}) {
  const { references, error, refresh } = useDocumentReferences(data.project.id)
  const intakeHref = projectContextHref(
    '/modules/documents/intake',
    data.project.id,
  )
  const isIntake = sectionId === 'intake'
  const searchInput = useRef<HTMLInputElement>(null)
  const emptyTitleId = useId()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const [source, setSource] = useState('all')
  const [editor, setEditor] = useState<DocumentReference | null>(null)
  const [message, setMessage] = useState('')
  const editReference = useCallback((reference: DocumentReference) => {
    setMessage('')
    setEditor(reference)
  }, [])
  const taskNames = useMemo(
    () => new Map(data.initialTasks.map((task) => [task.id, task.title])),
    [data.initialTasks],
  )
  const counts = { linked: 0, project: 0, unavailable: 0 }
  for (const reference of references) {
    counts[getLinkScope(reference, taskNames)]++
  }
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase()
    return references.filter(
      (reference) =>
        (scope === 'all' || scope === getLinkScope(reference, taskNames)) &&
        (source === 'all' ||
          (source === 'web'
            ? Boolean(getDocumentReferenceUrl(reference.location))
            : !getDocumentReferenceUrl(reference.location))) &&
        `${reference.name} ${reference.location} ${reference.taskId ?? ''} ${taskNames.get(reference.taskId ?? '') ?? ''}`
          .toLocaleLowerCase()
          .includes(search),
    )
  }, [references, query, scope, source, taskNames])
  const hasReferences = references.length > 0
  const hasFilters = query !== '' || scope !== 'all' || source !== 'all'
  function resetFilters() {
    setQuery('')
    setScope('all')
    setSource('all')
    searchInput.current?.focus()
  }
  const registerLink = (
    <a className="button-primary document-register-link" href={intakeHref}>
      + Register reference
    </a>
  )
  function saved(notice: string) {
    setMessage(notice)
    setEditor(null)
    refresh()
  }
  return (
    <section
      className="documents-workspace"
      aria-label="Document reference workspace"
    >
      <div className="documents-context">
        <div>
          <FileStackIcon />
          <span>
            {data.project.name}
            <small>Current project · References saved on this browser</small>
          </span>
        </div>
        <nav aria-label="Document workspace views">
          <a href={intakeHref} aria-current={isIntake ? 'page' : undefined}>
            Intake
          </a>
          <a
            href={projectContextHref(
              '/modules/documents/library',
              data.project.id,
            )}
            aria-current={
              sectionId === 'library' || !sectionId ? 'page' : undefined
            }
          >
            Library
          </a>
        </nav>
      </div>
      {!isIntake ? (
        <div
          className="document-metrics"
          aria-label="Document reference summary"
        >
          <article>
            <small>All references</small>
            <strong>{error ? '—' : references.length}</strong>
          </article>
          <article>
            <small>Linked to tasks</small>
            <strong>{error ? '—' : counts.linked}</strong>
          </article>
          <article>
            <small>Project-level</small>
            <strong>{error ? '—' : counts.project}</strong>
          </article>
          <article>
            <small>Unavailable task links</small>
            <strong>{error ? '—' : counts.unavailable}</strong>
          </article>
        </div>
      ) : null}
      <p className="documents-boundary-note">
        Register links, IDs and paths here. File upload, versions, OCR and
        approval workflows are still in progress.
      </p>
      {message ? (
        <p className="document-success" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <div className="document-error" role="alert">
          <strong>References could not be loaded.</strong>
          <p>
            Editing is paused to protect saved data. Check browser storage and
            retry.
          </p>
          <Button onClick={refresh}>Retry references</Button>
        </div>
      ) : null}
      {isIntake ? (
        <section className="document-intake-panel">
          <div>
            <p className="eyebrow">Document intake</p>
            <h2>Register a source document</h2>
            <p>
              Add the source location, then link it to a task when there is work
              to do.
            </p>
          </div>
          {!error ? (
            <DocumentReferenceForm
              projectId={data.project.id}
              tasks={data.initialTasks}
              onSaved={saved}
            />
          ) : null}
        </section>
      ) : (
        <>
          <div className="document-library-heading">
            <div>
              <p className="eyebrow">Document library</p>
              <h2>Your project documents</h2>
            </div>
            {hasReferences || error ? registerLink : null}
          </div>
          {!error && hasReferences ? (
            <div className="document-toolbar">
              <label>
                Search references
                <input
                  ref={searchInput}
                  type="search"
                  value={query}
                  placeholder="Document, location, or task…"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <label>
                Link scope
                <select
                  value={scope}
                  onChange={(event) => setScope(event.target.value)}
                >
                  <option value="all">All references</option>
                  <option value="linked">Linked to tasks</option>
                  <option value="project">Project-level</option>
                  <option value="unavailable">Unavailable task links</option>
                </select>
              </label>
              <label>
                Source type
                <select
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                >
                  <option value="all">All sources</option>
                  <option value="web">Web links</option>
                  <option value="id">IDs / paths</option>
                </select>
              </label>
              <Button disabled={!hasFilters} onClick={resetFilters}>
                Clear filters
              </Button>
            </div>
          ) : null}
          {!error && hasReferences ? (
            <DocumentLibraryTable
              references={filtered}
              tasks={data.initialTasks}
              projectHref={`${appBaseUrl}workspaces/${encodeURIComponent(data.workspace.slug)}/projects/${encodeURIComponent(data.project.id)}`}
              onEdit={editReference}
            />
          ) : null}
          {!error && filtered.length === 0 ? (
            <section
              className="document-library-empty"
              aria-labelledby={emptyTitleId}
            >
              <FileStackIcon />
              <h3 id={emptyTitleId}>
                {hasReferences ? 'No matching references' : 'No references yet'}
              </h3>
              <p>
                {hasReferences
                  ? 'Try a different search or reset the filters to see all references.'
                  : 'Register a link, ID or path to make a source available in this project.'}
              </p>
              {hasReferences ? (
                <Button onClick={resetFilters}>Reset filters</Button>
              ) : (
                registerLink
              )}
            </section>
          ) : null}
          {editor ? (
            <DocumentEditorModal onClose={() => setEditor(null)}>
              {error ? (
                <p role="alert">
                  References are unavailable. Close the editor and retry
                  loading.
                </p>
              ) : (
                <DocumentReferenceForm
                  projectId={data.project.id}
                  tasks={data.initialTasks}
                  reference={editor}
                  onSaved={saved}
                  onCancel={() => setEditor(null)}
                />
              )}
            </DocumentEditorModal>
          ) : null}
        </>
      )}
    </section>
  )
}

function getLinkScope(
  reference: DocumentReference,
  taskNames: ReadonlyMap<string, string>,
) {
  if (!reference.taskId) return 'project'
  return taskNames.has(reference.taskId) ? 'linked' : 'unavailable'
}

function DocumentEditorModal({
  children,
  onClose,
}: {
  children: React.ReactNode
  onClose: () => void
}) {
  return (
    <Modal
      className="document-editor-modal"
      aria-label="Document reference editor"
      onDismiss={onClose}
    >
      <header>
        <h2>Document reference</h2>
        <button
          type="button"
          aria-label="Close document editor"
          onClick={onClose}
        >
          <XIcon />
        </button>
      </header>
      {children}
    </Modal>
  )
}
