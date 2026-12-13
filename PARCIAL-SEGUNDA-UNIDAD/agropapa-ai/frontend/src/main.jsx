import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { ProveedorSalud } from './salud'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorSalud>
        <App />
      </ProveedorSalud>
    </BrowserRouter>
  </StrictMode>,
)
