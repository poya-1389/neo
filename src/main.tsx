import React from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import { Provider } from './store'
import App from './App'
import 'highlight.js/styles/github-dark.css'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <Provider>
        <App />
      </Provider>
    </MotionConfig>
  </React.StrictMode>
)
