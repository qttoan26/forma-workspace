import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { chromium } from '@playwright/test'

const dist = resolve(import.meta.dirname, '../../dist')
const base = '/forma-workspace/'
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}
const fallback = await readFile(resolve(dist, '404.html'))
assert.deepEqual(fallback, await readFile(resolve(dist, 'index.html')))
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  const path = resolve(dist, pathname.slice(base.length) || 'index.html')
  if (!pathname.startsWith(base) || !path.startsWith(dist + sep)) {
    res.writeHead(404).end()
    return
  }
  try {
    const bytes = await readFile(path)
    res
      .writeHead(200, {
        'content-type': mime[extname(path)] || 'application/octet-stream',
      })
      .end(bytes)
  } catch (error) {
    if (error.code !== 'ENOENT') {
      res.writeHead(500).end()
      return
    }
    res.writeHead(404, { 'content-type': 'text/html' }).end(fallback)
  }
})
server.listen(0, '127.0.0.1')
try {
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const home = origin + base
  const project = home + 'workspaces/forma/projects/project-1'
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    })
    page.setDefaultTimeout(10_000)
    const failures = []
    page.on('pageerror', (error) => failures.push(error.message))
    page.on('response', (response) => {
      if (response.request().resourceType() !== 'document' && !response.ok()) {
        failures.push(response.status() + ' ' + response.url())
      }
    })
    assert.equal((await page.goto(home)).status(), 200)
    await page.getByRole('heading', { name: 'Keep the work moving.' }).waitFor()
    await page.getByRole('link', { name: /Open project board/i }).click()
    await page.getByRole('heading', { name: 'Avengers Initiative' }).waitFor()
    assert.equal(page.url(), project)

    const deepLink = project + '?view=list&task=FOR-18'
    assert.equal((await page.goto(deepLink)).status(), 404)
    await page.getByRole('dialog', { name: 'Task details' }).waitFor()
    assert.equal(page.url(), deepLink)
    assert.equal((await page.reload()).status(), 404)
    await page.getByRole('dialog', { name: 'Task details' }).waitFor()

    const missing = home + 'workspaces/forma/projects/missing-project'
    assert.equal((await page.goto(missing)).status(), 404)
    await page.getByRole('heading', { name: 'Project not found' }).waitFor()
    await page.getByRole('link', { name: 'Back to workspace home' }).click()
    await page.getByRole('heading', { name: 'Keep the work moving.' }).waitFor()
    assert.equal(page.url(), home)

    const vendors = home + 'modules/vendors'
    assert.equal((await page.goto(vendors)).status(), 404)
    await page
      .getByRole('heading', { name: 'Vendor collaboration flow' })
      .waitFor()
    await page
      .getByRole('region', { name: 'Vendors areas' })
      .getByRole('link', { name: /Vendor deliveries/ })
      .click()
    await page.getByRole('heading', { name: 'Vendor deliveries' }).waitFor()

    const access = home + 'modules/admin/access'
    assert.equal((await page.goto(access)).status(), 404)
    await page
      .getByRole('heading', { name: 'Delivery milestone access' })
      .waitFor()
    assert.equal((await page.reload()).status(), 404)
    await page
      .getByText(/Access management is available in a connected workspace/)
      .waitFor()
    assert.equal(
      await page.getByRole('button', { name: 'Look up access' }).count(),
      0,
    )

    const automation = home + 'modules/automation'
    assert.equal((await page.goto(automation)).status(), 404)
    await page.getByRole('heading', { name: 'Automation flow' }).waitFor()
    await page
      .getByRole('region', { name: 'Automation areas' })
      .getByRole('link', { name: /Workflows/ })
      .click()
    await page.getByLabel('Workflow name').fill('Review handoff')
    await page.getByLabel('Trigger').selectOption('production')
    await page
      .getByLabel('Condition (optional)')
      .fill('QC has approved the package.')
    await page
      .getByLabel('Action', { exact: true })
      .fill('Prepare the delivery notice.')
    await page.getByLabel('Require manual approval before the action').check()
    assert.equal((await page.reload()).status(), 404)
    assert.equal(
      await page.getByLabel('Workflow name').inputValue(),
      'Review handoff',
    )
    assert.equal(await page.getByLabel('Trigger').inputValue(), 'production')
    assert.equal(
      await page.getByLabel('Condition (optional)').inputValue(),
      'QC has approved the package.',
    )
    assert.equal(
      await page.getByLabel('Action', { exact: true }).inputValue(),
      'Prepare the delivery notice.',
    )
    assert.equal(
      await page
        .getByLabel('Require manual approval before the action')
        .isChecked(),
      true,
    )
    await page.getByRole('button', { name: 'Preview draft' }).click()
    const preview = page.getByRole('region', { name: 'Draft preview' })
    await preview.getByText('Previewing Review handoff').waitFor()
    const steps = await preview.getByRole('listitem').allTextContents()
    assert.deepEqual(steps, [
      'TriggerProduction package ready for handoff',
      'ConditionQC has approved the package.',
      'ApprovalWait for manual approval.',
      'ActionPrepare the delivery notice.',
    ])
    await page.getByRole('button', { name: 'Clear draft' }).click()
    assert.equal(await preview.getByRole('listitem').count(), 0)
    assert.equal(await page.getByLabel('Workflow name').inputValue(), '')
    assert.equal((await page.reload()).status(), 404)
    assert.equal(await page.getByLabel('Workflow name').inputValue(), '')
    assert.equal(await page.getByLabel('Trigger').inputValue(), 'manual')

    assert.equal((await page.goto(automation + '/runs')).status(), 404)
    await page
      .getByRole('region', { name: 'Run history implementation status' })
      .waitFor()
    const projects = home + 'modules/work/projects'
    assert.equal((await page.goto(projects)).status(), 404)
    await page.getByRole('button', { name: 'New project', exact: true }).click()
    const create = page.getByRole('dialog', { name: 'Create project' })
    await create
      .getByRole('textbox', { name: 'Project name' })
      .fill('Local Pages project')
    await create.getByRole('textbox', { name: 'Project key' }).fill('PAGES')
    await create.getByRole('button', { name: 'Create project' }).click()
    const original = page.getByRole('article', {
      name: 'Local Pages project',
      exact: true,
    })
    const projectLink = await original
      .getByRole('link', { name: 'Open project' })
      .getAttribute('href')
    assert.ok(projectLink)
    await original.getByRole('button', { name: 'Edit project' }).click()
    const edit = page.getByRole('dialog', { name: 'Edit project' })
    await edit
      .getByRole('textbox', { name: 'Project name' })
      .fill('Renamed Pages project')
    await edit.getByRole('button', { name: 'Save changes' }).click()
    await edit.waitFor({ state: 'hidden' })
    assert.equal((await page.reload()).status(), 404)
    const renamed = page.getByRole('article', {
      name: 'Renamed Pages project',
      exact: true,
    })
    assert.equal(
      await renamed
        .getByRole('link', { name: 'Open project' })
        .getAttribute('href'),
      projectLink,
    )

    const localId = projectLink.split('/').at(-1)
    assert.equal(
      (
        await page.goto(home + 'modules/work/members?project=' + localId)
      ).status(),
      404,
    )
    await page
      .getByRole('textbox', { name: 'Member name' })
      .fill('Local operator')
    await page
      .getByRole('textbox', { name: 'Member role' })
      .fill('Package owner')
    await page.getByRole('button', { name: 'Add local member' }).click()
    const team = page.getByRole('region', { name: 'Project team' })
    await team.getByText('Local operator', { exact: true }).waitFor()
    assert.equal((await page.reload()).status(), 404)
    await team.getByText('Local operator', { exact: true }).waitFor()
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    )

    assert.deepEqual(failures, [])
    console.log(
      'Pages static fallback passed on mobile: dashboard, task deep link and reload, project not found, Vendors, Admin access, Automation draft preview, local project editing, and project members.',
    )
  } finally {
    await browser.close()
  }
} finally {
  server.close()
}
