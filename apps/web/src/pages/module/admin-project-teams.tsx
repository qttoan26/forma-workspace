import { useEffect, useState } from 'react'
import {
  readLocalProject,
  subscribeProjectCatalog,
} from '@/entities/project/lib/project-catalog'
import type { Member } from '@/entities/member/model/member'
import {
  members as sampleMembers,
  project as sampleProject,
} from '@/pages/project-board/project-board-data'
import { projectContextHref } from '@/shared/workspace/project-context-href'
import { useProjectCatalog } from './use-project-catalog'
import './admin-project-teams.css'

type Roster =
  | { status: 'loading' | 'error' | 'missing' }
  | { status: 'ready'; members: readonly Member[] }

export function AdminProjectTeams({
  accountId,
  projectId = sampleProject.id,
  onProjectChange,
}: {
  accountId?: string | undefined
  projectId?: string | undefined
  onProjectChange?: ((id: string) => void) | undefined
}) {
  const catalog = useProjectCatalog(accountId)
  const scopedAccount = catalog.scope?.accountId
  const scopedWorkspace = catalog.scope?.workspaceId
  const [attempt, setAttempt] = useState(0)
  const [search, setSearch] = useState('')
  const [roster, setRoster] = useState<Roster>({ status: 'loading' })
  const sample = projectId === sampleProject.id

  useEffect(() => {
    if (sample || !scopedAccount || !scopedWorkspace) return
    const scope = { accountId: scopedAccount, workspaceId: scopedWorkspace }
    let active = true
    let revision = 0
    async function loadRoster() {
      const request = ++revision
      try {
        const record = await readLocalProject(scope, projectId)
        if (active && request === revision) {
          setRoster(
            record
              ? { status: 'ready', members: record.members }
              : { status: 'missing' },
          )
        }
      } catch {
        if (active && request === revision) setRoster({ status: 'error' })
      }
    }
    void loadRoster()
    const unsubscribe = subscribeProjectCatalog(scope, () => {
      void loadRoster()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [attempt, projectId, sample, scopedAccount, scopedWorkspace])

  const visibleRoster: Roster = sample
    ? { status: 'ready', members: sampleMembers }
    : roster
  const members = visibleRoster.status === 'ready' ? visibleRoster.members : []
  const query = search.trim().toLocaleLowerCase()
  const matches = members.filter((member) =>
    `${member.name} ${member.role}`.toLocaleLowerCase().includes(query),
  )
  const workHref = projectContextHref('/modules/work/members', projectId)
  const projectsHref = projectContextHref('/modules/work/projects')

  return (
    <section
      className="module-state-card admin-project-teams"
      aria-labelledby="project-team-directory"
    >
      <h2 id="project-team-directory">Project team directory</h2>
      <p>
        View sample and browser-local project rosters. These names and roles are
        used for assignment, not account access or workspace permissions.
      </p>
      <label>
        Current project
        <select
          value={projectId}
          disabled={catalog.loading || !onProjectChange}
          onChange={(event) => onProjectChange?.(event.target.value)}
        >
          {!catalog.projects.some((project) => project.id === projectId) ? (
            <option value={projectId}>Requested project</option>
          ) : null}
          {catalog.projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </label>
      {catalog.error || visibleRoster.status === 'error' ? (
        <div role="alert">
          <p>Saved project teams could not be loaded.</p>
          <button
            className="button-secondary"
            type="button"
            onClick={() => {
              catalog.retry()
              setRoster({ status: 'loading' })
              setAttempt((value) => value + 1)
            }}
          >
            Try again
          </button>
        </div>
      ) : catalog.loading || visibleRoster.status === 'loading' ? (
        <p role="status">Loading project team…</p>
      ) : visibleRoster.status === 'missing' ? (
        <>
          <p>This project is not available in your browser catalog.</p>
          <a href={projectsHref}>Browse Work projects</a>
        </>
      ) : (
        <>
          <p>
            <a href={workHref}>
              {sample
                ? 'View sample project members'
                : 'Manage local members in Work'}
            </a>
          </p>
          {members.length ? (
            <>
              <label>
                Find a member
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              {matches.length ? (
                <ul aria-label="Project roster">
                  {matches.map((member) => (
                    <li key={member.id}>
                      <strong>{member.name}</strong>
                      <span>{member.role}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p role="status">No members match your search.</p>
              )}
            </>
          ) : (
            <p>No members have been added to this project.</p>
          )}
        </>
      )}
    </section>
  )
}
