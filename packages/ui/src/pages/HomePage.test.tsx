import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { workspaces } from '../shared/api/endpoints'
import type { Workspace } from '../shared/types'
import { HomePage } from './HomePage'
import { LoginPage } from './LoginPage'

vi.mock('../shared/api/endpoints', async (importActual) => ({
  ...(await importActual<typeof import('../shared/api/endpoints')>()),
  workspaces: { list: vi.fn(), create: vi.fn() },
}))
vi.mock('../shared/api/auth', async (importActual) => ({
  ...(await importActual<typeof import('../shared/api/auth')>()),
  isDevModeAuth: () => true,
}))

const workspace = (id: string, name: string) => ({ id, name }) as Workspace

const open = (address = '/') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/workspace/:id" element={<p>In a workspace</p>} />
      </Routes>
    </MemoryRouter>
  )

describe('HomePage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('links to every workspace', async () => {
    vi.mocked(workspaces.list).mockResolvedValue([workspace('a', 'Alpha'), workspace('b', 'Beta')])
    open()
    expect(await screen.findByRole('link', { name: /Alpha/ })).toHaveAttribute(
      'href',
      '/workspace/a'
    )
    expect(screen.getByRole('link', { name: /Beta/ })).toHaveAttribute('href', '/workspace/b')
    expect(workspaces.create).not.toHaveBeenCalled()
  })

  it('makes the first workspace and opens it', async () => {
    vi.mocked(workspaces.list).mockResolvedValue([])
    vi.mocked(workspaces.create).mockResolvedValue(workspace('new', 'Default Workspace'))
    open()
    expect(await screen.findByText('In a workspace')).toBeInTheDocument()
    expect(workspaces.create).toHaveBeenCalledTimes(1)
  })

  it('says so when the API does not answer', async () => {
    vi.mocked(workspaces.list).mockRejectedValue(new Error('down'))
    vi.mocked(workspaces.create).mockRejectedValue(new Error('down'))
    open()
    expect(await screen.findByText(/check that the API is running/)).toBeInTheDocument()
  })

  it('is where Skip Login leads in development', async () => {
    vi.mocked(workspaces.list).mockResolvedValue([workspace('a', 'Alpha')])
    open('/login')
    fireEvent.click(screen.getByRole('button', { name: /skip login/i }))
    expect(await screen.findByRole('link', { name: /Alpha/ })).toBeInTheDocument()
  })
})
