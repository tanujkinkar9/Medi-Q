import { test, expect } from '@playwright/test'

test('patient joins a clinic queue and sees a token on the public board', async ({ page }) => {
  await page.route('**/api/clinics/public', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        clinics: [{ name: 'City Health Clinic', slug: 'city-health-clinic' }]
      })
    })
  })
  await page.route('**/api/clinics/city-health-clinic/queue', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          clinic: { slug: 'city-health-clinic', name: 'City Health Clinic' },
          token: 'MQ-001',
          status: 'waiting'
        })
      })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        clinic: { name: 'City Health Clinic', slug: 'city-health-clinic' },
        queue: [{ token: 'MQ-001', status: 'waiting', estimatedWaitMinutes: 0 }]
      })
    })
  })
  await page.route('**/api/clinics/city-health-clinic', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        name: 'City Health Clinic',
        slug: 'city-health-clinic',
        averageConsultationMinutes: 15
      })
    })
  })
  await page.route('**/api/clinics/city-health-clinic/queue/MQ-001', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'MQ-001',
        status: 'waiting',
        peopleAhead: 0,
        estimatedWaitMinutes: 0,
        averageConsultationMinutes: 15
      })
    })
  })

  await page.goto('/join?clinic=city-health-clinic')
  await expect(page.getByLabel('Clinic')).toHaveValue('city-health-clinic')
  await page.getByLabel('Full name').fill('Asha Patel')
  await page.getByLabel('Phone number').fill('9876543210')
  await page.getByRole('button', { name: 'Join queue' }).click()

  await expect(page).toHaveURL(/\/waiting\?.*token=MQ-001/)
  await expect(page.getByText('City Health Clinic')).toBeVisible()
  await expect(page.getByText('MQ-001', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/estimate uses 15 minutes per patient ahead/i)).toBeVisible()
})

test('patient sees the clinic break end and no imminent-turn message during a break', async ({ page }) => {
  const breakUntil = new Date(Date.now() + 10 * 60000).toISOString()
  await page.route('**/api/clinics/city-health-clinic', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ name: 'City Health Clinic', slug: 'city-health-clinic' })
    })
  })
  await page.route('**/api/clinics/city-health-clinic/queue/MQ-001', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'MQ-001',
        status: 'waiting',
        peopleAhead: 0,
        estimatedWaitMinutes: 1,
        clinicBreakUntil: breakUntil,
        averageConsultationMinutes: 15
      })
    })
  })
  await page.route('**/api/clinics/city-health-clinic/queue', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        clinicBreakUntil: breakUntil,
        queue: [{ token: 'MQ-001', status: 'waiting', estimatedWaitMinutes: 1 }]
      })
    })
  })

  await page.goto('/waiting?clinic=city-health-clinic&token=MQ-001')

  await expect(page.getByText(/Doctor is on a break until/i)).toBeVisible()
  await expect(page.getByText('Your turn can be any time now.')).toHaveCount(0)
})
