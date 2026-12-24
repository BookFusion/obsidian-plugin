import { beforeEach, describe, expect, test, vi } from 'vitest'
import { BOOK_PATH, TestSync, buildAtomicHighlight, buildBook, buildHighlight } from './support/sync'

const NOTE = `---
progress: 10
rating: 5
---
Text before

%%begin-book-1%%
Progress: 10
%%end-book-1%%
Text after

%%begin-highlight-a%%
Quote a
%%end-highlight-a%%
Note on a

%%begin-highlight-c%%
Quote c
%%end-highlight-c%%
Note on c
`

let sync: TestSync

beforeEach(() => {
  sync = new TestSync()
})

function expectInOrder (text: string, fragments: string[]): void {
  const positions = fragments.map((fragment) => text.indexOf(fragment))

  expect(positions).not.toContain(-1)
  expect(positions).toEqual([...positions].sort((a, b) => a - b))
}

describe('Magic', () => {
  describe('book', () => {
    beforeEach(async () => {
      await sync.write(BOOK_PATH, NOTE)
    })

    // https://github.com/BookFusion/obsidian-plugin/issues/11
    test('updates both the frontmatter and the body', async () => {
      await sync.process(buildBook({ frontmatter: 'progress: 50', content: 'Progress: 50' }))

      expect(await sync.readFrontmatter()).toMatchObject({ progress: 50 })
      expect(await sync.read()).toContain('%%begin-book-1%%\nProgress: 50\n%%end-book-1%%')
    })

    test.each([
      ['highlights', { highlights: [buildHighlight('a', { content: 'New quote' })] }],
      ['atomic highlights', { highlights: [buildAtomicHighlight('a')], atomic_highlights: true }]
    ])('keeps the updated frontmatter when there are %s', async (_, attributes) => {
      await sync.process(buildBook({ frontmatter: 'progress: 50', content: 'Progress: 50', ...attributes }))

      expect(await sync.readFrontmatter()).toMatchObject({ progress: 50 })
    })

    test('updates the frontmatter when the body is the same', async () => {
      await sync.process(buildBook({ frontmatter: 'progress: 50', content: 'Progress: 10' }))

      expect(await sync.readFrontmatter()).toMatchObject({ progress: 50 })
    })

    test('keeps user properties and text', async () => {
      await sync.process(buildBook({ frontmatter: 'progress: 50', content: 'Progress: 50' }))

      expect(await sync.readFrontmatter()).toMatchObject({ rating: 5 })
      expectInOrder(await sync.read(), ['Text before', 'Progress: 50', 'Text after', 'Note on a', 'Note on c'])
    })

    test('keeps the frontmatter when the page has none', async () => {
      await sync.process(buildBook({ frontmatter: null, content: 'Progress: 50' }))

      expect(await sync.readFrontmatter()).toEqual({ progress: 10, rating: 5 })
    })

    test('updates the body and reports a failure when the frontmatter is invalid', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})

      await sync.process(buildBook({ frontmatter: 'progress: [', content: 'Progress: 50' }))

      expect(await sync.read()).toContain('Progress: 50')
      expect(await sync.readFrontmatter()).toEqual({ progress: 10, rating: 5 })
      expect(sync.report.booksFailed).toMatchObject([{ path: BOOK_PATH }])
    })

    test.each([
      ['both changed', 'progress: 50', 'Progress: 50', 1],
      ['only the frontmatter changed', 'progress: 50', 'Progress: 10', 1],
      ['only the body changed', 'progress: 10', 'Progress: 50', 1],
      ['nothing changed', 'progress: 10', 'Progress: 10', 0]
    ])('reports the book correctly when %s', async (_, frontmatter, content, count) => {
      await sync.process(buildBook({ frontmatter, content }))

      expect(sync.report.booksModified).toHaveLength(count)
    })
  })

  test('updates the frontmatter of a note created by the previous sync', async () => {
    await sync.process(buildBook({ frontmatter: 'progress: 10', highlights: [buildHighlight('a')] }))
    await sync.process(buildBook({ frontmatter: 'progress: 50', highlights: [buildHighlight('a')] }))

    expect(await sync.readFrontmatter()).toEqual({ progress: 50 })
  })

  describe('highlights', () => {
    beforeEach(async () => {
      await sync.write(BOOK_PATH, NOTE)
    })

    test('updates existing highlights and keeps notes around them', async () => {
      await sync.process(buildBook({ highlights: [buildHighlight('a', { content: 'New quote' })] }))

      const text = await sync.read()
      expectInOrder(text, ['New quote', 'Note on a', 'Quote c', 'Note on c'])
      expect(text).not.toContain('Quote a')
    })

    test.each([
      ['before the next highlight', { next: 'highlight-c' }, ['Note on a', 'Quote b', 'Quote c']],
      ['after the previous highlight', { previous: 'highlight-a' }, ['Note on a', 'Quote b', 'Quote c']],
      ['at the end when its neighbors are unknown', { previous: 'highlight-x' }, ['Note on a', 'Note on c', 'Quote b']]
    ])('inserts a new highlight %s', async (_, attributes, order) => {
      await sync.process(buildBook({ highlights: [buildHighlight('b', attributes)] }))

      expectInOrder(await sync.read(), order)
    })

    test('inserts several new highlights in order', async () => {
      await sync.process(buildBook({
        highlights: [
          buildHighlight('b1', { previous: 'highlight-a', next: 'highlight-b2' }),
          buildHighlight('b2', { previous: 'highlight-b1', next: 'highlight-c' })
        ]
      }))

      expectInOrder(await sync.read(), ['Quote a', 'Quote b1', 'Quote b2', 'Quote c'])
    })

    test('adds chapter headings', async () => {
      await sync.process(buildBook({ highlights: [buildHighlight('b', { chapter_heading: '## Chapter' })] }))

      expect(await sync.read()).toContain('## Chapter\nQuote b')
    })
  })

  test('stores atomic highlights in their own files', async () => {
    const page = (content: string): any =>
      buildBook({ atomic_highlights: true, highlights: [buildAtomicHighlight('b', { content })] })

    await sync.write(BOOK_PATH, NOTE)
    await sync.process(page('Quote'))
    await sync.write('Highlights/b.md', await sync.read('Highlights/b.md') + 'My note')
    await sync.process(page('New quote'))

    expect(await sync.read()).toContain('[[b]]')
    expect(await sync.read('Highlights/b.md')).toContain('New quote')
    expect(await sync.read('Highlights/b.md')).toContain('My note')
  })
})

describe('Smart Insert', () => {
  test('only inserts new highlights', async () => {
    await sync.write(BOOK_PATH, NOTE)
    await sync.process(buildBook({
      update_strategy: 'insert',
      frontmatter: 'progress: 50',
      content: 'Progress: 50',
      highlights: [
        buildHighlight('a', { content: 'New quote' }),
        buildHighlight('b', { previous: 'highlight-a', next: 'highlight-c' })
      ]
    }))

    const text = await sync.read()
    expect(await sync.readFrontmatter()).toEqual({ progress: 10, rating: 5 })
    expectInOrder(text, ['Progress: 10', 'Quote a', 'Note on a', 'Quote b', 'Quote c'])
    expect(text).not.toContain('New quote')
  })
})

describe('Append', () => {
  test('adds highlights to the end and keeps everything else', async () => {
    await sync.write(BOOK_PATH, NOTE)
    await sync.process(buildBook({
      update_strategy: 'append',
      frontmatter: 'progress: 50',
      highlights: [buildHighlight('b'), buildHighlight('d')]
    }))

    const text = await sync.read()
    expect(text.startsWith(NOTE)).toBe(true)
    expectInOrder(text, ['Note on c', 'Quote b', 'Quote d'])
  })
})

describe('Replace', () => {
  test('overwrites the note', async () => {
    await sync.write(BOOK_PATH, NOTE)
    await sync.process(buildBook({
      update_strategy: 'replace',
      frontmatter: 'progress: 50',
      content: 'Progress: 50',
      highlights: [buildHighlight('b')]
    }))

    const text = await sync.read()
    expect(await sync.readFrontmatter()).toEqual({ progress: 50 })
    expectInOrder(text, ['Progress: 50', 'Quote b'])
    expect(text).not.toContain('Text before')
    expect(text).not.toContain('Quote a')
  })
})

describe('new note', () => {
  test.each([
    ['magic', true],
    ['insert', true],
    ['append', false],
    ['replace', false]
  ] as const)('is created with the %s policy', async (policy, hasComments) => {
    await sync.process(buildBook({
      update_strategy: policy,
      frontmatter: 'progress: 10',
      highlights: [buildHighlight('a'), buildHighlight('b')]
    }))

    const text = await sync.read()
    expect(await sync.readFrontmatter()).toEqual({ progress: 10 })
    expectInOrder(text, ['Book', 'Quote a', 'Quote b'])
    expect(text.includes('%%')).toBe(hasComments)
    expect(sync.report.booksCreated).toEqual([{ path: BOOK_PATH }])
  })
})

test('index pages are overwritten', async () => {
  const page = { type: 'index', directory: 'Books', filename: 'Index.md', update_strategy: 'magic' } as const

  await sync.process({ ...page, content: 'Old' })
  await sync.process({ ...page, content: 'New' })

  expect(await sync.read('Books/Index.md')).toBe('New')
})
