import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Doctor from './Doctor'

const { startBreak, endBreak, useStaffQueue } = vi.hoisted(() => ({
  startBreak: vi.fn(),
  endBreak: vi.fn(),
  useStaffQueue: vi.fn()
}))

vi.mock('../../components/Sidebar', () => ({
  default: () => <nav aria-label="Staff navigation" />
}))

vi.mock('../../hooks/useStaffQueue', () => ({
  useStaffQueue
}))

beforeEach(() => {
  useStaffQueue.mockReturnValue({
    queue: [],
    loading: false,
    error: '',
    actionError: '',
    doctorBreakUntil: null,
    clinicBreakUntil: null,
    doctorHasConsultation: false,
    callNext: vi.fn(),
    startBreak,
    endBreak,
    updateStatus: vi.fn()
  })
})
afterEach(() => vi.clearAllMocks())

test('doctor can select a custom break duration', async () => {
  const user = userEvent.setup()
  render(<Doctor />)

  await user.selectOptions(screen.getByLabelText('Break duration'), 'custom')
  await user.clear(screen.getByLabelText('Custom minutes'))
  await user.type(screen.getByLabelText('Custom minutes'), '37')
  await user.click(screen.getByRole('button', { name: 'Start break' }))

  expect(startBreak).toHaveBeenCalledWith(37)
})

test('doctor can end an active break early', async () => {
  useStaffQueue.mockReturnValue({
    queue: [],
    loading: false,
    error: '',
    actionError: '',
    doctorBreakUntil: '2026-03-01T10:15:00.000Z',
    clinicBreakUntil: '2026-03-01T10:15:00.000Z',
    doctorHasConsultation: false,
    callNext: vi.fn(),
    startBreak,
    endBreak,
    updateStatus: vi.fn()
  })
  const user = userEvent.setup()
  render(<Doctor />)

  expect(screen.getAllByText(/Doctor is on a break until/i)).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'End break early' }))

  expect(endBreak).toHaveBeenCalledOnce()
})
