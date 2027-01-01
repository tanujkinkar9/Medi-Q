import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import JoinQueue from './JoinQueue'
import api from '../../api'

vi.mock('../../api', () => ({
  default: {
    post: vi.fn()
  }
}))

afterEach(cleanup)

function WaitingLocation() {
  const location = useLocation()
  return <p>Live status URL: {location.pathname}{location.search}</p>
}

test('patient can join a clinic queue and receive a token', async () => {
  api.post.mockResolvedValue({
    data: {
      clinic: { slug: 'city-health-clinic' },
      token: 'MQ-001'
    }
  })

  render(
    <MemoryRouter initialEntries={['/join?clinic=city-health-clinic']}>
      <Routes>
        <Route path="/join" element={<JoinQueue />} />
        <Route path="/waiting" element={<WaitingLocation />} />
      </Routes>
    </MemoryRouter>
  )

  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Asha Patel' } })
  fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '+91 98765 43210' } })
  fireEvent.click(screen.getByRole('button', { name: 'Join queue' }))

  expect(await screen.findByText('Live status URL: /waiting?clinic=city-health-clinic&token=MQ-001')).toBeInTheDocument()
  expect(api.post).toHaveBeenCalledWith(
    '/clinics/city-health-clinic/queue',
    { name: 'Asha Patel', phone: '+91 98765 43210' }
  )
})
