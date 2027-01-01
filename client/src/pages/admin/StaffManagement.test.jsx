import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import StaffManagement from './StaffManagement'
import api from '../../api'

vi.mock('../../api', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    delete: vi.fn()
  }
}))

vi.mock('../../components/Sidebar', () => ({
  default: () => <nav aria-label="Staff navigation" />
}))

afterEach(cleanup)

const clinicSettings = {
  name: 'City Health Clinic',
  slug: 'city-health-clinic',
  averageConsultationMinutes: 15
}

test('clinic admin can print a QR code that pre-fills their clinic code', async () => {
  api.get.mockImplementation((url) => Promise.resolve({
    data: url === '/admin/staff'
      ? { staff: [], invitations: [] }
      : clinicSettings
  }))
  const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})

  render(<StaffManagement />)

  expect(await screen.findByRole('img', { name: 'Clinic join QR code' })).toBeInTheDocument()
  expect(screen.getByLabelText('Patient join link')).toHaveValue(
    `${window.location.origin}/join?clinic=city-health-clinic`
  )
  await userEvent.click(screen.getByRole('button', { name: 'Print QR code' }))
  expect(printSpy).toHaveBeenCalledOnce()

  printSpy.mockRestore()
})

test('clinic admin can save an average consultation time from 11 to 15 minutes', async () => {
  api.get.mockImplementation((url) => Promise.resolve({
    data: url === '/admin/staff'
      ? { staff: [], invitations: [] }
      : clinicSettings
  }))
  api.patch.mockResolvedValue({
    data: { ...clinicSettings, averageConsultationMinutes: 11 }
  })

  render(<StaffManagement />)

  const select = await screen.findByLabelText('Average consultation time')
  expect(select).toHaveValue('15')
  expect([...select.options].map((option) => option.value)).toEqual(['11', '12', '13', '14', '15'])
  await userEvent.selectOptions(select, '11')
  fireEvent.click(screen.getByRole('button', { name: 'Save clinic settings' }))

  expect(api.patch).toHaveBeenCalledWith('/admin/clinic/settings', {
    averageConsultationMinutes: 11
  })
  expect(await screen.findByRole('status')).toHaveTextContent('Clinic settings saved.')
})
