import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router'
import { ProtectedRoute } from './ProtectedRoute'
import { LoginPage } from '../pages/LoginPage'
import * as auth from '../shared/api/auth'

vi.mock('../shared/api/auth', async (orig) => ({
  ...(await orig<typeof import('../shared/api/auth')>()),
  isAuthenticated: vi.fn(),
  isDevModeAuth: vi.fn(() => false),
}))
vi.mock('../shared/api', () => ({
  auth: { login: vi.fn().mockResolvedValue({ token: 't' }) },
  setToken: vi.fn(),
}))

function Where() {
  const l = useLocation()
  return <div data-testid="where">{`${l.pathname}${l.search}${l.hash}`}</div>
}

function renderAt(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route
          path="/workspace/:id"
          element={
            <ProtectedRoute>
              <Where />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div data-testid="where">HOME</div>} />
      </Routes>
    </MemoryRouter>
  )
}

async function signIn() {
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'a@b.c' } })
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'pw' } })
  fireEvent.submit(screen.getByLabelText(/email/i).closest('form')!)
}

describe('shared link through sign-in', () => {
  beforeEach(() => vi.mocked(auth.isAuthenticated).mockReturnValue(false))

  it('returns to the link, with query and hash, after signing in', async () => {
    renderAt('/workspace/ws1?viewpoint=abc_-&x=1#h')
    // not signed in: sent to the login page
    await screen.findByLabelText(/email/i)
    vi.mocked(auth.isAuthenticated).mockReturnValue(true)
    await signIn()
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe('/workspace/ws1?viewpoint=abc_-&x=1#h')
    )
  })

  it('ignores an outside address in the redirect parameter', async () => {
    render(
      <MemoryRouter initialEntries={['/login?redirect=%2F%2Fevil.example%2Fx']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div data-testid="where">HOME</div>} />
        </Routes>
      </MemoryRouter>
    )
    await signIn()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('HOME'))
  })
})
