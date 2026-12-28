import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { IconContext } from '@phosphor-icons/react/dist/lib/context'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import { MessagesProvider } from './context/MessagesContext'
import { NotificationsProvider } from './context/NotificationsContext'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <MessagesProvider>
            <NotificationsProvider>
              <IconContext.Provider value={{ weight: 'bold' }}>
                <App />
              </IconContext.Provider>
            </NotificationsProvider>
          </MessagesProvider>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
