import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ViewpointPanel } from './ViewpointPanel'
import { useViewpointStore } from './store'

describe('ViewpointPanel', () => {
  beforeEach(() => {
    useViewpointStore.getState().reset()
  })

  it('opens the form with one click on + New', async () => {
    const user = userEvent.setup()
    render(<ViewpointPanel />)

    await user.click(screen.getByRole('button', { name: '+ New' }))

    expect(screen.getByLabelText('Name *')).toBeInTheDocument()
  })

  it('returns to the + New button when the form is cancelled', async () => {
    const user = userEvent.setup()
    render(<ViewpointPanel />)

    await user.click(screen.getByRole('button', { name: '+ New' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByLabelText('Name *')).not.toBeInTheDocument()
    expect(screen.queryByText('Save Viewpoint')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ New' })).toBeInTheDocument()
  })

  it('lists the new viewpoint and returns to the + New button', async () => {
    const user = userEvent.setup()
    render(<ViewpointPanel />)

    await user.click(screen.getByRole('button', { name: '+ New' }))
    await user.type(screen.getByLabelText('Name *'), 'Overview')
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(screen.getByText('Overview')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ New' })).toBeInTheDocument()
  })
})
