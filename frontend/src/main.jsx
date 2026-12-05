import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { ToastProvider } from './components/Toaster.jsx'
import AnswerPage from './components/AnswerPage.jsx'
import ScrollThumb from './components/ScrollThumb.jsx'
import { isAnswerLink } from './lib/answerLink.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAnswerLink() ? (
      <AnswerPage />
    ) : (
      <ToastProvider>
        <App />
      </ToastProvider>
    )}
    <ScrollThumb />
  </StrictMode>,
)
