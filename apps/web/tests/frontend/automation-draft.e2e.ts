import { expect, test } from '@playwright/test'

test('only previews the current draft and keeps edits after reload', async ({
  context,
  page,
}) => {
  await context.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'member-2' }),
    }),
  )
  await page.goto('/modules/automation/workflows')
  const name = page.getByRole('textbox', { name: 'Workflow name' })
  const trigger = page.getByRole('combobox', { name: 'Trigger' })
  const action = page.getByRole('textbox', { name: 'Action', exact: true })
  const approval = page.getByRole('checkbox', {
    name: 'Require manual approval before the action',
  })
  const previewButton = page.getByRole('button', { name: 'Preview draft' })
  const preview = page.getByRole('region', { name: 'Draft preview' })
  const status = preview.getByRole('status')

  await name.fill('Review references')
  await trigger.selectOption('manual')
  await action.fill('Collect the document references')
  await previewButton.click()
  await expect(status).toHaveText('Previewing Review references')
  await expect(preview.getByRole('listitem')).toHaveCount(2)

  await name.fill('  Review references  ')
  await expect(status).toHaveText('Previewing Review references')
  await trigger.selectOption('documents')
  await approval.check()
  await expect(status).toHaveText(
    'Draft changed. Select Preview draft to see the updated steps.',
  )
  await expect(preview.getByRole('listitem')).toHaveCount(0)

  await previewButton.click()
  await expect(status).toHaveText('Previewing Review references')
  await expect(preview.getByRole('listitem')).toHaveText([
    'TriggerDocument reference added',
    'ApprovalWait for manual approval.',
    'ActionCollect the document references',
  ])

  await action.fill('Prepare the review checklist')
  await expect(preview.getByRole('listitem')).toHaveCount(0)
  await page.reload()
  await expect(action).toHaveValue('Prepare the review checklist')
  await expect(approval).toBeChecked()
  await expect(trigger).toHaveValue('documents')
  await expect(preview.getByRole('listitem')).toHaveCount(0)
  await previewButton.click()
  await expect(preview.getByText('Prepare the review checklist')).toBeVisible()

  await page.getByRole('button', { name: 'Clear draft' }).click()
  await expect(status).toHaveText(
    'Complete the draft to see the workflow steps here.',
  )
  await expect(preview.getByRole('listitem')).toHaveCount(0)
})
