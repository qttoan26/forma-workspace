import { expect, test } from '@playwright/test'

test('reads the selected local roster from Admin without treating it as access', async ({
  page,
  context,
}) => {
  let accountId = 'member-2'
  await context.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: accountId }),
    }),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/modules/work/projects')
  await page.getByRole('button', { name: 'New project', exact: true }).click()
  const create = page.getByRole('dialog', { name: 'Create project' })
  await create.getByRole('textbox', { name: 'Project name' }).fill('Ops North')
  await create.getByRole('textbox', { name: 'Project key' }).fill('OPSN')
  await create
    .getByRole('button', { name: 'Create project', exact: true })
    .click()
  const projectLink = await page
    .getByRole('article', { name: 'Ops North', exact: true })
    .getByRole('link', { name: 'Open project' })
    .getAttribute('href')
  const projectId = projectLink?.split('/').at(-1)
  expect(projectId).toBeTruthy()
  const query = `?project=${projectId}`

  await page.goto('/modules/admin/teams')
  const directory = page.getByRole('region', { name: 'Project team directory' })
  const picker = directory.getByRole('combobox', { name: 'Current project' })
  await expect(directory.getByText('Tony Stark', { exact: true })).toBeVisible()
  await picker.selectOption({ label: 'Ops North' })
  await expect(page).toHaveURL(`/modules/admin/teams${query}`)
  await expect(
    directory.getByText('No members have been added to this project.'),
  ).toBeVisible()
  const manage = directory.getByRole('link', {
    name: 'Manage local members in Work',
  })
  await expect(manage).toHaveAttribute('href', `/modules/work/members${query}`)
  await expect(
    directory.getByText(/not account access or workspace permissions/),
  ).toBeVisible()
  await expect(
    directory.getByRole('button', { name: /invite|permission|grant/i }),
  ).toHaveCount(0)

  const work = await context.newPage()
  await work.goto(`/modules/work/members${query}`)
  await work.getByRole('textbox', { name: 'Member name' }).fill('Mai Pham')
  await work
    .getByRole('textbox', { name: 'Member role' })
    .fill('Quality reviewer')
  await work.getByRole('button', { name: 'Add local member' }).click()
  await expect(directory.getByText('Mai Pham', { exact: true })).toBeVisible()
  await expect(directory.getByText('Tony Stark', { exact: true })).toHaveCount(
    0,
  )
  await page.reload()
  await expect(picker).toHaveValue(projectId!)
  await directory
    .getByRole('searchbox', { name: 'Find a member' })
    .fill('reviewer')
  await expect(directory.getByText('Mai Pham', { exact: true })).toBeVisible()
  await directory
    .getByRole('searchbox', { name: 'Find a member' })
    .fill('absent')
  await expect(
    directory.getByText('No members match your search.'),
  ).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)

  await picker.selectOption('project-1')
  await expect(directory.getByText('Tony Stark', { exact: true })).toBeVisible()
  await expect(directory.getByText('Mai Pham', { exact: true })).toHaveCount(0)
  await page.goto('/modules/admin/teams?project=not-in-catalog')
  await expect(
    directory.getByText(
      'This project is not available in your browser catalog.',
    ),
  ).toBeVisible()
  await expect(directory.getByText('Tony Stark', { exact: true })).toHaveCount(
    0,
  )
  accountId = 'member-1'
  await page.goto(`/modules/admin/teams${query}`)
  await expect(
    directory.getByText(
      'This project is not available in your browser catalog.',
    ),
  ).toBeVisible()
  await expect(directory.getByText('Mai Pham', { exact: true })).toHaveCount(0)
})
