import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import Receptionist from './Receptionist'

const { addWalkIn } = vi.hoisted(() => ({ addWalkIn: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

vi.mock('../../components/Sidebar', () => ({
  default: () => <nav aria-label="Staff navigation" />
}))

vi.mock('../../hooks/useStaffQueue', () => ({
  useStaffQueue: () => ({
    queue: [],
    loading: false,
    error: '',
    actionError: '',
    updateStatus: vi.fn(),
    addWalkIn
  })
}))

test('staff confirms before adding a duplicate walk-in', async () => {
  addWalkIn
    .mockRejectedValueOnce({
      response: {
        data: {
          confirmationRequired: true,
          message: 'An active queue entry already exists for this phone number today.'
        }
      }
    })
    .mockResolvedValueOnce({ token: 'MQ-002' })
  const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)

  render(<Receptionist />)
  await userEvent.type(screen.getByLabelText('Full name'), 'Walk-in Patient')
  await userEvent.type(screen.getByLabelText('Phone number'), '9876543210')
  await userEvent.click(screen.getByRole('button', { name: 'Add to queue' }))

  expect(confirmSpy).toHaveBeenCalledOnce()
  expect(addWalkIn).toHaveBeenNthCalledWith(2, {
    name: 'Walk-in Patient',
    phone: '9876543210',
    confirmDuplicate: true
  })
  expect(await screen.findByRole('status')).toHaveTextContent('Added MQ-002 to the queue.')
  confirmSpy.mockRestore()
})

test('walk-in phone validation rejects letters without submitting', async () => {
  render(<Receptionist />)
  await userEvent.type(screen.getByLabelText('Full name'), 'Walk-in Patient')
  await userEvent.type(screen.getByLabelText('Phone number'), '98765abc10')
  await userEvent.click(screen.getByRole('button', { name: 'Add to queue' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Phone number must be exactly 10 digits and start with 6-9.'
  )
  expect(addWalkIn).not.toHaveBeenCalled()
})
