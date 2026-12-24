import { AtomicHighlightPage, BookPage, HighlightBlock, Page } from 'src/bookfusion_api'
import EventEmitter from 'src/event_emitter'
import PageProcessor from 'src/pages_processor'
import SyncReport from 'src/sync_report'
import { FileManager, TFile, Vault, parseYaml } from './obsidian'

export const BOOK_PATH = 'Books/Book.md'

export function buildBook (attributes: Partial<BookPage> = {}): BookPage {
  return {
    type: 'book',
    id: 'book-1',
    directory: 'Books',
    filename: 'Book.md',
    update_strategy: 'magic',
    frontmatter: null,
    content: 'Book',
    highlights: [],
    atomic_highlights: false,
    ...attributes
  }
}

export function buildHighlight (id: string, attributes: Partial<HighlightBlock> = {}): HighlightBlock {
  return { id: `highlight-${id}`, content: `Quote ${id}`, chapter_heading: null, previous: null, next: null, ...attributes }
}

export function buildAtomicHighlight (id: string, attributes: Partial<AtomicHighlightPage> = {}): AtomicHighlightPage {
  return { ...buildHighlight(id), directory: 'Highlights', filename: `${id}.md`, link: `[[${id}]]`, ...attributes }
}

/**
 * A vault together with everything needed to sync pages into it.
 */
export class TestSync {
  report = new SyncReport()
  private readonly vault = new Vault()
  private readonly processor: PageProcessor

  constructor () {
    const events = new EventEmitter()
    events.on('bookCreated', ({ filePath }) => this.report.bookCreated(filePath))
    events.on('bookModified', ({ filePath }) => this.report.bookModified(filePath))
    events.on('bookFailed', ({ filePath, error }) => this.report.bookFailed(filePath, error))
    events.on('indexFailed', ({ filePath, error }) => this.report.indexFailed(filePath, error))
    events.on('highlightModified', ({ filePath, count }) => this.report.highlightModified(filePath, count))

    this.processor = new PageProcessor({
      app: { vault: this.vault, fileManager: new FileManager(this.vault) },
      events,
      tryCreateFolder: async (path: string) => await this.vault.createFolder(path)
    } as any)
  }

  /**
   * Syncs a page with a report of its own, as if it was a separate sync.
   */
  async process (page: Page): Promise<void> {
    this.report = new SyncReport()
    await this.processor.process(page)
  }

  async write (path: string, content: string): Promise<void> {
    const file = this.vault.getAbstractFileByPath(path)

    if (file instanceof TFile) {
      await this.vault.modify(file, content)
    } else {
      await this.vault.create(path, content)
    }
  }

  async read (path: string = BOOK_PATH): Promise<string> {
    return await this.vault.read(new TFile(path))
  }

  async readFrontmatter (path: string = BOOK_PATH): Promise<any> {
    return parseYaml((await this.read(path)).match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '')
  }
}
