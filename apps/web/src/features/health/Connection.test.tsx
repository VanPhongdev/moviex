import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Connection } from './Connection'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('rejects an invalid payload and retries on click', async () => {
  const fetchFixture = vi.fn()
    .mockResolvedValueOnce(Response.json({ status: 'unknown' }))
    .mockResolvedValueOnce(Response.json({ status: 'ok' }))
  vi.stubGlobal('fetch', fetchFixture)
  render(<QueryClientProvider client={new QueryClient()}><Connection /></QueryClientProvider>)
  expect(screen.getByText('Đang kiểm tra kết nối…')).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Đã kết nối API')).toBeTruthy()
  expect(fetchFixture).toHaveBeenCalledTimes(2)
  expect(fetchFixture.mock.calls[0][0]).toBe('/api/v1/health')
})
