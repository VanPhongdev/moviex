import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { MailAction } from './MailAction'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

test('verification clears fragment and waits for explicit confirmation', async () => {
  history.replaceState(null, '', '/verify-email#token=fixture')
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', send)
  render(<MailAction action="verify-email" />)
  expect(location.hash).toBe('')
  expect(send).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText(/đã được xác minh/)).toBeTruthy()
  expect(send.mock.calls[0][0]).toBe('/api/v1/auth/verify-email')
})

test('password reset validates locally and reports expired links', async () => {
  history.replaceState(null, '', '/reset-password#token=fixture')
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 400 }))
  vi.stubGlobal('fetch', send)
  render(<MailAction action="reset-password" />)
  const first = screen.getByLabelText('Mật khẩu mới')
  const second = screen.getByLabelText('Nhập lại mật khẩu')
  const value = crypto.randomUUID()
  fireEvent.change(first, { target: { value } })
  fireEvent.change(second, { target: { value: 'different' } })
  fireEvent.click(screen.getByRole('button'))
  expect(screen.getByRole('alert').textContent).toMatch(/chưa khớp/)
  expect(send).not.toHaveBeenCalled()
  fireEvent.change(second, { target: { value } })
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText(/đã hết hạn/)).toBeTruthy()
})
