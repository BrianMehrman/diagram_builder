/** From the Export button to the file on disk. The server is replaced, the drawing of a PNG too */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExportButton } from './ExportButton'
import { useExportStore } from './store'

const SVG_URL = 'data:image/svg+xml;base64,PHN2Zy8+'
/** jsdom has no `blob.text()` */
const textOf = (blob: Blob) =>
  new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.readAsText(blob)
  })
const saved: { name: string; blob: Blob }[] = []
let lastBlob: Blob

const answer = (content: string, extension: string, mimeType: string) =>
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        content,
        filename: `diagram.${extension}`,
        extension,
        mimeType,
        stats: { nodeCount: 2, edgeCount: 1, duration: 5, size: content.length },
      }),
    })
  )

describe('exporting to a file', () => {
  beforeEach(() => {
    saved.length = 0
    useExportStore.getState().reset()
    URL.createObjectURL = (blob: Blob) => {
      lastBlob = blob
      return 'blob:x'
    }
    URL.revokeObjectURL = () => {}
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      saved.push({ name: this.download, blob: lastBlob })
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const exportAs = async (format: 'mermaid' | 'png') => {
    const user = userEvent.setup()
    render(<ExportButton />)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByTestId('export-button'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    useExportStore.getState().setFormat(format)
    await user.click(await screen.findByTestId('export-submit-button'))
    return user
  }

  it('saves what the server sent, under its name', async () => {
    answer('flowchart TD', 'mmd', 'text/x-mermaid')
    const user = await exportAs('mermaid')
    await user.click(await screen.findByRole('button', { name: 'Download' }))
    expect(saved.map(({ name }) => name)).toEqual(['diagram.mmd'])
    expect(await textOf(saved[0]!.blob)).toBe('flowchart TD')
    expect(saved[0]!.blob.type).toBe('text/x-mermaid')
  })

  it('saves a PNG drawn from the SVG of the server', async () => {
    answer(SVG_URL, 'txt', 'text/plain')
    const drawn: string[] = []
    vi.stubGlobal(
      'Image',
      class {
        src = ''
        naturalWidth = 40
        naturalHeight = 30
        decode() {
          drawn.push(this.src)
          return Promise.resolve()
        }
      }
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
    } as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      done
    ) {
      done(new Blob([`${this.width}x${this.height}`], { type: 'image/png' }))
    })
    const user = await exportAs('png')
    await user.click(await screen.findByRole('button', { name: 'Download' }))
    expect(drawn).toEqual([SVG_URL])
    expect(saved.map(({ name }) => name)).toEqual(['diagram.png'])
    expect(saved[0]!.blob.type).toBe('image/png')
    expect(await textOf(saved[0]!.blob)).toBe('80x60')
  })

  it('says so when the PNG cannot be drawn', async () => {
    answer(SVG_URL, 'txt', 'text/plain')
    vi.stubGlobal(
      'Image',
      class {
        decode() {
          return Promise.reject(new Error('The drawing is damaged'))
        }
      }
    )
    await exportAs('png')
    await waitFor(() => expect(screen.getByText(/The drawing is damaged/)).toBeInTheDocument())
  })
})
