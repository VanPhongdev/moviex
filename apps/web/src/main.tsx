import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { motion, MotionConfig } from 'framer-motion'
import { Connection } from './features/health/Connection'
import { MailAction } from './features/auth/MailAction'
import './theme.css'

const client = new QueryClient()

function Home() {
  return (
    <main className="scene flex min-h-dvh flex-col justify-between px-[7vw] py-[7vh]">
      <div className="text-3xl font-black tracking-tighter">Movie<span className="text-brand">X</span></div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-36 mb-[6vh]">
        <h1 lang="en" className="mb-10 text-[clamp(3rem,8vw,8rem)] leading-[0.94] font-extrabold tracking-[-0.065em]">
          Beyond<br />the screen<span className="text-brand">.</span>
        </h1>
        <Connection />
      </motion.div>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/verify-email" element={<MailAction action="verify-email" />} />
          <Route path="/reset-password" element={<MailAction action="reset-password" />} />
          <Route path="*" element={<a href="/">Về trang chủ MovieX</a>} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </MotionConfig>,
)
