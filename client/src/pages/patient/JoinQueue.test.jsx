import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, test, vi } from 'vitest'
import JoinQueue from './JoinQueue'
import api from '../../api'

vi.mock('../../api', () => ({
  default: {
    post: vi.fn()
  }
}))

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
        <Route path="/waiting" element={<p>Waiting page</p>} />
      </Routes>
    </MemoryRouter>
  )

  await userEvent.type(screen.getByLabelText(/full name/i), 'Asha Patel')
  await userEvent.type(screen.getByLabelText(/phone number/i), '+91 98765 43210')
  await userEvent.click(screen.getByRole('button', { name: 'Join queue' }))

  expect(await screen.findByText('Waiting page')).toBeInTheDocument()
  expect(api.post).toHaveBeenCalledWith(
    '/clinics/city-health-clinic/queue',
    { name: 'Asha Patel', phone: '+91 98765 43210' }
  )
})
