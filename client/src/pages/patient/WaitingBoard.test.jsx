import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import WaitingBoard from './WaitingBoard'

vi.mock('../../api', () => ({
  default: {
    get: vi.fn((url) => {
      if (url.endsWith('/queue/MQ-001')) {
        return Promise.resolve({
          data: { token: 'MQ-001', status: 'waiting', peopleAhead: 0, estimatedWaitMinutes: 0 }
        })
      }
      if (url.endsWith('/queue')) {
        return Promise.resolve({
          data: {
            queue: [
              { token: 'MQ-001', status: 'waiting', estimatedWaitMinutes: 0, name: 'Hidden Patient' }
            ]
          }
        })
      }
      return Promise.resolve({ data: { name: 'City Health Clinic', slug: 'city-health-clinic' } })
    })
  }
}))

vi.mock('../../socket', () => ({
  createQueueSocket: () => ({
    on: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn()
  })
}))

test('public waiting board shows tokens but not patient details', async () => {
  render(
    <MemoryRouter initialEntries={['/waiting?clinic=city-health-clinic&token=MQ-001']}>
      <WaitingBoard />
    </MemoryRouter>
  )

  expect((await screen.findAllByText('MQ-001')).length).toBeGreaterThan(0)
  expect(screen.queryByText('Hidden Patient')).not.toBeInTheDocument()
  expect(screen.getByText(/public board displays tokens only/i)).toBeInTheDocument()
})
