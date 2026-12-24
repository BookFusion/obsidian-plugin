/**
 * In-memory stand-in for the parts of the Obsidian API that the sync code uses.
 */
import { vi } from 'vitest'
import { parse, stringify } from 'yaml'

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/

export const requestUrl = vi.fn<(request: { body: string }) => Promise<{ status: number, json: any }>>()

export function parseYaml (text: string): any {
  return parse(text, { logLevel: 'error' })
}

export function normalizePath (path: string): string {
  return path.replace(/\/+/g, '/').replace(/^\/|\/$/g, '')
}

export class TFile {
  constructor (readonly path: string) {}
}

export class TFolder {
  constructor (readonly path: string) {}
}

export class Vault {
  private readonly entries = new Map<string, TFile | TFolder>()
  private readonly contents = new Map<string, string>()

  getAbstractFileByPath (path: string): TFile | TFolder | null {
    return this.entries.get(path) ?? null
  }

  async createFolder (path: string): Promise<TFolder> {
    this.assertMissing(path)

    const folder = new TFolder(path)
    this.entries.set(path, folder)
    return folder
  }

  async create (path: string, data: string): Promise<TFile> {
    this.assertMissing(path)

    const file = new TFile(path)
    this.entries.set(path, file)
    this.contents.set(path, data)
    return file
  }

  async read (file: TFile): Promise<string> {
    const data = this.contents.get(file.path)
    if (data == null) throw new Error(`File not found: ${file.path}`)
    return data
  }

  async modify (file: TFile, data: string): Promise<void> {
    this.contents.set(file.path, data)
  }

  async append (file: TFile, data: string): Promise<void> {
    this.contents.set(file.path, await this.read(file) + data)
  }

  private assertMissing (path: string): void {
    if (this.entries.has(path)) throw new Error(`Already exists: ${path}`)
  }
}

export class FileManager {
  constructor (private readonly vault: Vault) {}

  /**
   * Like Obsidian, always works on the current contents of the file and keeps its body as is.
   */
  async processFrontMatter (file: TFile, fn: (frontmatter: any) => void): Promise<void> {
    const text = await this.vault.read(file)
    const match = text.match(FRONTMATTER)
    const body = text.slice(match?.[0].length ?? 0)
    const frontmatter = parseYaml(match?.[1] ?? '') ?? {}

    fn(frontmatter)

    const isEmpty = Object.keys(frontmatter).length === 0
    await this.vault.modify(file, isEmpty ? body : `---\n${stringify(frontmatter)}---\n${body}`)
  }
}
