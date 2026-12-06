import { useEffect, useState } from 'react'

import { subscribeProjectCatalog } from '@/entities/project/lib/project-catalog'
import {
  project as sampleProject,
  workspace,
} from '@/pages/project-board/project-board-data'
import { subscribeProjectTasks } from '@/entities/task/lib/task-broadcast'
import { isDemoMode, loadAuthSession } from '@/shared/auth/auth-session'
import { currentDemoMember } from '@/shared/demo/demo-members'
import { projectBoardRepository } from '@/pages/project-board/project-board-repository'
import type { ProjectBoardData } from '@/pages/project-board/project-board-data-parser'

export function useWorkData(projectId = 'project-1', accountId?: string) {
  const [data, setData] = useState<ProjectBoardData | null>(null)
  const [errorProject, setErrorProject] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | undefined>(() =>
    isDemoMode() ? currentDemoMember.id : undefined,
  )
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let revision = 0
    async function load() {
      const request = ++revision
      try {
        const result = await projectBoardRepository.getProjectBoard({
          workspaceSlug: 'forma',
          projectId,
          accountId,
        })
        if (active && request === revision) {
          setData(result)
          setErrorProject(null)
        }
      } catch {
        if (active && request === revision) setErrorProject(projectId)
      }
    }
    void load()
    const unsubscribe = subscribeProjectTasks(projectId, () => {
      void load()
    })
    const catalogAccount =
      accountId ?? (isDemoMode() ? currentDemoMember.id : undefined)
    const unsubscribeCatalog =
      catalogAccount && projectId !== sampleProject.id
        ? subscribeProjectCatalog(
            { accountId: catalogAccount, workspaceId: workspace.id },
            () => {
              void load()
            },
          )
        : undefined
    const onFocus = () => {
      void load()
    }
    if (!unsubscribeCatalog) window.addEventListener('focus', onFocus)
    return () => {
      active = false
      unsubscribe()
      unsubscribeCatalog?.()
      if (!unsubscribeCatalog) window.removeEventListener('focus', onFocus)
    }
  }, [attempt, projectId, accountId])

  useEffect(() => {
    let active = true
    if (!isDemoMode()) {
      void loadAuthSession()
        .then((session) => {
          if (active) setUserId(session?.user.id)
        })
        .catch(() => undefined)
    }
    return () => {
      active = false
    }
  }, [])

  return {
    data: data?.project.id === projectId ? data : null,
    error: errorProject === projectId,
    userId,
    retry: () => setAttempt((value) => value + 1),
  }
}
