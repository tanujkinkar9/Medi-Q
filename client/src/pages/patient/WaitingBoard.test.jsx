import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import WaitingBoard from './WaitingBoard'
import api from '../../api'

vi.mock('../../api', () => ({
  default: {
    get: vi.fn((url) => {
      if (url.endsWith('/queue/MQ-001')) {
        return Promise.resolve({
          data: {
            token: 'MQ-001',
            status: 'waiting',
            peopleAhead: 0,
            estimatedWaitMinutes: 0,
            averageConsultationMinutes: 11
          }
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

afterEach(cleanup)

test('patient token status polls every five seconds and keeps queue details private', async () => {
  const intervalSpy = vi.spyOn(window, 'setInterval')
  render(
    <MemoryRouter initialEntries={['/waiting?clinic=city-health-clinic&token=MQ-001']}>
      <WaitingBoard />
    </MemoryRouter>
  )

  expect((await screen.findAllByText('MQ-001')).length).toBeGreaterThan(0)
  expect(screen.queryByText('Hidden Patient')).not.toBeInTheDocument()
  expect(screen.getByText(/public board displays tokens only/i)).toBeInTheDocument()
  expect(screen.getByText(/estimate uses 11 minutes per patient ahead/i)).toBeInTheDocument()
  expect(api.get).toHaveBeenCalledWith('/clinics/city-health-clinic/queue/MQ-001')
  expect(intervalSpy).toHaveBeenCalledWith(expect.any(Function), 5000)
  intervalSpy.mockRestore()
})
