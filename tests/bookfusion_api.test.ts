import { expect, test } from 'vitest'
import { APIError, Page, SyncAbortedError, SyncTask } from 'src/bookfusion_api'
import { requestUrl } from './support/obsidian'
import { buildBook } from './support/sync'

function respondWith (...responses: Array<{ ids: string[], cursor: string | null }>): void {
  for (const { ids, cursor } of responses) {
    const pages = ids.map((id) => buildBook({ id }))
    requestUrl.mockResolvedValueOnce({ status: 200, json: { pages, cursor, next_sync_cursor: 'next' } })
  }
}

async function collectIds (pages: AsyncGenerator<Page>): Promise<string[]> {
  const ids = []
  for await (const page of pages) ids.push((page as any).id)
  return ids
}

test('goes through all pages of results', async () => {
  respondWith({ ids: ['1', '2'], cursor: 'a' }, { ids: ['3'], cursor: null })

  const task = new SyncTask({ token: 'token' })

  expect(await collectIds(task.run('initial'))).toEqual(['1', '2', '3'])
  expect(requestUrl.mock.calls.map(([{ body }]) => JSON.parse(body).cursor)).toEqual(['initial', 'a'])
  expect(task.lastResponse.next_sync_cursor).toBe('next')
  expect(task.isRunning).toBe(false)
})

test('stops when the cursor does not change', async () => {
  respondWith({ ids: ['1'], cursor: 'a' }, { ids: ['2'], cursor: 'a' })

  await expect(collectIds(new SyncTask({ token: 'token' }).run(null))).rejects.toThrow('same as current')
})

test('stops when cursors are looped', async () => {
  respondWith({ ids: [], cursor: 'a' }, { ids: [], cursor: 'b' }, { ids: [], cursor: 'a' })

  await expect(collectIds(new SyncTask({ token: 'token' }).run(null))).rejects.toThrow('looped')
})

test('reports the error message returned by the server', async () => {
  requestUrl.mockResolvedValueOnce({ status: 401, json: { message: 'Invalid token' } })

  await expect(collectIds(new SyncTask({ token: 'token' }).run(null))).rejects.toThrow(new APIError('Invalid token'))
})

test('handles error responses that are not JSON', async () => {
  requestUrl.mockResolvedValueOnce({
    status: 502,
    get json () { return JSON.parse('<html>') }
  })

  await expect(collectIds(new SyncTask({ token: 'token' }).run(null))).rejects.toThrow('Something went wrong')
})

test('can be aborted', async () => {
  respondWith({ ids: ['1'], cursor: 'a' }, { ids: ['2'], cursor: null })

  const task = new SyncTask({ token: 'token' })
  const pages = task.run(null)

  expect((await pages.next()).value).toMatchObject({ id: '1' })
  task.abort()
  await expect(pages.next()).rejects.toThrow(SyncAbortedError)
  expect(task.isRunning).toBe(false)
})
