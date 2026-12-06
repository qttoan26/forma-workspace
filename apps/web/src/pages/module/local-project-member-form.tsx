import { useState, type FormEvent } from 'react'

import {
  addLocalProjectMember,
  localMemberInput,
  type ProjectCatalogScope,
} from '@/entities/project/lib/project-catalog'
import { Button, Field } from '@/shared/ui'

export function LocalProjectMemberForm({
  scope,
  projectId,
}: {
  scope: ProjectCatalogScope
  projectId: string
}) {
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice('')
    const result = localMemberInput.safeParse({ name, role })
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Check the member details.')
      return
    }
    setBusy(true)
    try {
      await addLocalProjectMember(scope, projectId, result.data)
      setName('')
      setRole('')
      setNotice(`${result.data.name} added to this project.`)
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Could not save the member.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="work-local-member-form"
      onSubmit={(event) => void save(event)}
    >
      <p>
        Local members can own tasks and packages or review quality. This does
        not invite anyone or grant account access.
      </p>
      <Field label="Member name">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
        />
      </Field>
      <Field label="Member role">
        <input
          value={role}
          onChange={(event) => setRole(event.target.value)}
          maxLength={80}
          required
        />
      </Field>
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? 'Adding member…' : 'Add local member'}
      </Button>
      {error ? <p role="alert">{error}</p> : null}
      {notice ? <p role="status">{notice}</p> : null}
    </form>
  )
}
