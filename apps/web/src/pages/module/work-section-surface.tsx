import { lazy, Suspense, useState } from 'react'
import { localDateKey } from '@/shared/lib/local-date-key'
import { WorkTaskExplorer } from './work-task-explorer'
import { WorkActivityFeed } from './work-activity-feed'
import { defaultWorkTaskSearch, type WorkTaskSearch } from './work-task-filters'
import { TaskTimeline } from '@/widgets/task-timeline/task-timeline'
import { WorkInsightsPanel } from '@/widgets/work-insights/work-insights-panel'
import { ScrollRegion } from '@/shared/ui/scroll-region/scroll-region'
import type { Task } from '@/entities/task/model/task'
import { TaskDeadlineBadge } from '@/entities/task/ui/task-deadline-badge'
import { getTaskDeadline, taskStatusLabels } from '@/entities/task/model/task'
import type { ProjectBoardData } from '@/pages/project-board/project-board-data-parser'
import { useWorkData } from '@/pages/module/use-work-data'
import type { WorkSection } from '@/shared/workspace/work-section-registry'
import { workSectionPath } from '@/shared/workspace/work-section-registry'
import { isDemoMode } from '@/shared/auth/auth-session'
import { currentDemoMember } from '@/shared/demo/demo-members'
import { project as sampleProject } from '@/pages/project-board/project-board-data'
import { LocalProjectMemberForm } from './local-project-member-form'

import { projectHref as hrefForProject } from '@/entities/project/lib/project-href'
import { WorkProjects } from './work-projects'
import { ProjectPicker } from './project-picker'

import './work-section-surface.css'

const appBaseUrl = import.meta.env.BASE_URL

const WorkInbox = lazy(() =>
  import('./work-inbox').then((module) => ({ default: module.WorkInbox })),
)

const SharedTaskTable = lazy(() =>
  import('@/widgets/task-table/task-table').then((module) => ({
    default: module.TaskTable,
  })),
)

function TaskTable({ tasks, data }: { tasks: Task[]; data: ProjectBoardData }) {
  const projectHref = hrefForProject(data.workspace.slug, data.project.id)
  return (
    <Suspense fallback={<p role="status">Loading task table…</p>}>
      <SharedTaskTable
        tasks={tasks}
        members={data.members}
        getTaskHref={(taskId) =>
          `${projectHref}?task=${encodeURIComponent(taskId)}`
        }
        emptyMessage="No tasks to display."
      />
    </Suspense>
  )
}

export function WorkSectionSurface({
  section,
  taskSearch,
  onTaskSearchChange,
  projectId = 'project-1',
  accountId,
  onProjectChange,
}: {
  section: WorkSection
  taskSearch?: WorkTaskSearch | undefined
  onTaskSearchChange?: ((search: WorkTaskSearch) => void) | undefined
  projectId?: string | undefined
  accountId?: string | undefined
  onProjectChange?: ((id: string) => void) | undefined
}) {
  const [localSearch, setLocalSearch] = useState(defaultWorkTaskSearch)
  if (section.status === 'implementation')
    return (
      <section
        className="module-state-card"
        aria-label={`${section.label} implementation status`}
      >
        <h2>What will appear here</h2>
        <p>
          {section.id === 'activity'
            ? 'Workspace-wide events will appear here when the activity feed is connected. Task comments are available inside each task.'
            : 'Team membership and responsibilities are managed in Admin.'}
        </p>
      </section>
    )
  if (section.id === 'projects')
    return (
      <WorkProjects
        accountId={accountId}
        query={(taskSearch ?? localSearch).query}
        onQueryChange={(query) =>
          (onTaskSearchChange ?? setLocalSearch)({
            ...defaultWorkTaskSearch,
            query,
          })
        }
      />
    )
  return (
    <WorkSectionDataSurface
      key={`${accountId ?? ''}:${projectId}`}
      projectId={projectId}
      accountId={accountId}
      onProjectChange={onProjectChange}
      section={section}
      taskSearch={taskSearch ?? localSearch}
      onTaskSearchChange={onTaskSearchChange ?? setLocalSearch}
    />
  )
}

function WorkSectionDataSurface({
  section,
  taskSearch,
  onTaskSearchChange,
  projectId = 'project-1',
  accountId,
  onProjectChange,
}: {
  section: WorkSection
  taskSearch: WorkTaskSearch
  onTaskSearchChange: (search: WorkTaskSearch) => void
  projectId?: string | undefined
  accountId?: string | undefined
  onProjectChange?: ((id: string) => void) | undefined
}) {
  const { data, error, userId, retry } = useWorkData(projectId, accountId)
  if (error)
    return (
      <section className="module-state-card" role="alert">
        <h2>Work could not be loaded</h2>
        <p>Try loading the current project again.</p>
        <a href={`${appBaseUrl}modules/work/projects`}>Browse projects</a>
        <button type="button" className="module-primary-action" onClick={retry}>
          Try again
        </button>
      </section>
    )
  if (!data) return <p role="status">Loading current work…</p>

  const projectHref = hrefForProject(data.workspace.slug, data.project.id)
  const today = localDateKey()
  const tasks = data.initialTasks
  const completed = tasks.filter((task) => task.status === 'done').length
  const completion = tasks.length
    ? Math.round((completed / tasks.length) * 100)
    : 0
  const datedTasks =
    section.id === 'calendar'
      ? tasks
          .flatMap((task) => {
            const deadline = getTaskDeadline(task)
            return deadline ? [{ task, deadline }] : []
          })
          .sort((a, b) => a.deadline.localeCompare(b.deadline))
      : []

  return (
    <section className="work-surface" aria-label={`${section.label} details`}>
      {onProjectChange ? (
        <ProjectPicker
          projectId={data.project.id}
          projectName={data.project.name}
          accountId={accountId}
          onChange={onProjectChange}
        />
      ) : null}
      {isDemoMode() && section.id !== 'inbox' ? (
        <p className="work-data-context">
          Demo workspace · Uses the same saved tasks as the project board.
        </p>
      ) : null}
      {section.id === 'overview' ? (
        <>
          <section className="work-metric-grid" aria-label="Work summary">
            <article>
              <small>Open tasks</small>
              <strong>{tasks.length - completed}</strong>
              <span>In the current project</span>
            </article>
            <article>
              <small>In progress</small>
              <strong>
                {tasks.filter((task) => task.status === 'in-progress').length}
              </strong>
              <span>Tasks being worked on</span>
            </article>
            <article>
              <small>Completed</small>
              <strong>{completed}</strong>
              <span>{completion}% of tasks</span>
            </article>
            <article>
              <small>Project members</small>
              <strong>{data.members.length}</strong>
              <span>{data.project.name}</span>
            </article>
          </section>
          <WorkInsightsPanel
            tasks={tasks}
            members={data.members}
            projectName={data.project.name}
          />
          <section className="work-panel">
            <div className="work-panel-heading">
              <h2>Current tasks</h2>
              <a
                href={`${appBaseUrl}${workSectionPath('tasks').slice(1)}${data.project.id === 'project-1' ? '' : `?project=${encodeURIComponent(data.project.id)}`}`}
              >
                View all tasks
              </a>
            </div>
            <TaskTable
              tasks={tasks.filter((task) => task.status !== 'done')}
              data={data}
            />
          </section>
        </>
      ) : null}
      {section.id === 'tasks' ? (
        <WorkTaskExplorer
          data={data}
          userId={userId}
          search={taskSearch}
          onSearchChange={onTaskSearchChange}
        />
      ) : null}
      {section.id === 'my-tasks' ? (
        <>
          <p className="work-data-context">
            {data.members.find((member) => member.id === userId)?.name ??
              'Your account is not linked to a project member yet.'}
          </p>
          {data.members.some((member) => member.id === userId) ? (
            <WorkTaskExplorer
              data={data}
              userId={userId}
              personal
              search={taskSearch}
              onSearchChange={onTaskSearchChange}
            />
          ) : (
            <p className="work-empty-state">
              Personal assignments will be shown once your account is linked.
            </p>
          )}
        </>
      ) : null}
      {section.id === 'activity' ? <WorkActivityFeed data={data} /> : null}
      {section.id === 'inbox' ? (
        <Suspense fallback={<p role="status">Loading inbox…</p>}>
          <WorkInbox data={data} userId={userId} />
        </Suspense>
      ) : null}
      {section.id === 'timeline' ? (
        <section className="work-panel">
          <div className="work-panel-heading">
            <h2>Delivery sequence</h2>
            <a href={`${projectHref}?view=timeline`}>Open project timeline</a>
          </div>
          <TaskTimeline
            tasks={tasks}
            members={data.members}
            getTaskHref={(taskId) =>
              `${projectHref}?view=timeline&task=${encodeURIComponent(taskId)}`
            }
          />
        </section>
      ) : null}
      {section.id === 'calendar' ? (
        <section className="work-panel">
          <div className="work-panel-heading">
            <h2>Task deadlines</h2>
            <a href={`${projectHref}?view=calendar`}>Open project calendar</a>
          </div>
          <p className="work-data-context">
            Scheduled by deadline. {tasks.length - datedTasks.length} tasks have
            no deadline.
          </p>
          {datedTasks.length ? (
            <ScrollRegion
              label="Task deadline list"
              className="work-agenda-list"
            >
              {datedTasks.map(({ task, deadline }) => (
                <article key={task.id}>
                  <span>
                    <time dateTime={deadline}>{deadline}</time>
                    <TaskDeadlineBadge task={task} today={today} />
                  </span>
                  <a
                    href={`${projectHref}?view=calendar&task=${encodeURIComponent(task.id)}`}
                  >
                    {task.title}
                  </a>
                  <small>{taskStatusLabels[task.status]}</small>
                </article>
              ))}
            </ScrollRegion>
          ) : (
            <p className="work-empty-state">
              Add due dates or deadlines to tasks to see the schedule.
            </p>
          )}
        </section>
      ) : null}
      {section.id === 'members' ? (
        <section className="work-panel" aria-label="Project team">
          {data.project.id !== sampleProject.id &&
          (accountId || isDemoMode()) ? (
            <LocalProjectMemberForm
              scope={{
                accountId: accountId ?? currentDemoMember.id,
                workspaceId: data.workspace.id,
              }}
              projectId={data.project.id}
            />
          ) : null}
          {data.members.length === 0 ? <p>No local members yet.</p> : null}
          <div className="work-team-grid">
            {data.members.map((member) => (
              <article className="work-person-card" key={member.id}>
                <span className="work-person-avatar">{member.initials}</span>
                <strong>{member.name}</strong>
                <small>{member.role}</small>
                <p>
                  {tasks.filter((task) => task.assigneeId === member.id).length}{' '}
                  assigned tasks
                </p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  )
}
