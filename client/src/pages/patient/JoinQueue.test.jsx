import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import JoinQueue from './JoinQueue'
import api from '../../api'

vi.mock('../../api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({
      data: { clinics: [{ name: 'City Health Clinic', slug: 'city-health-clinic' }] }
    }),
    post: vi.fn()
  }
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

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

  expect(await screen.findByRole('option', { name: 'City Health Clinic' })).toBeInTheDocument()
  expect(screen.getByLabelText('Clinic')).toHaveValue('city-health-clinic')
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Asha Patel' } })
  fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '9876543210' } })
  fireEvent.click(screen.getByRole('button', { name: 'Join queue' }))

  expect(await screen.findByText('Live status URL: /waiting?clinic=city-health-clinic&token=MQ-001')).toBeInTheDocument()
  expect(api.post).toHaveBeenCalledWith(
    '/clinics/city-health-clinic/queue',
    { name: 'Asha Patel', phone: '9876543210' }
  )
})

test('patient phone validation rejects non-digit and overlong numbers without submitting', async () => {
  render(
    <MemoryRouter initialEntries={['/join?clinic=city-health-clinic']}>
      <Routes><Route path="/join" element={<JoinQueue />} /></Routes>
    </MemoryRouter>
  )

  await screen.findByRole('option', { name: 'City Health Clinic' })
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Asha Patel' } })
  fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '98765432100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Join queue' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Phone number must be exactly 10 digits and start with 6-9.'
  )
  expect(api.post).not.toHaveBeenCalled()
})
