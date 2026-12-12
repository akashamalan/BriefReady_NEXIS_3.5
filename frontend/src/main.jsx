import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { ToastProvider } from './components/Toaster.jsx'
import AnswerPage from './components/AnswerPage.jsx'
import ScrollThumb from './components/ScrollThumb.jsx'
import CrashScreen from './components/CrashScreen.jsx'
import SharedInbox from './components/SharedInbox.jsx'
import { isAnswerLink } from './lib/answerLink.js'
import { sharedSecret } from './lib/inbox.js'

const shared = sharedSecret()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CrashScreen>
      {isAnswerLink() ? (
        <AnswerPage />
      ) : shared ? (
        <SharedInbox secret={shared} />
      ) : (
        <ToastProvider>
          <App />
        </ToastProvider>
      )}
    </CrashScreen>
    <ScrollThumb />
  </StrictMode>,
)
