import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './AppV2';
import './styles.css';
import './marketing.css';
import './app-v2.css';
import './motion.css';

// Enables the reveal system before first paint so elements animate in cleanly.
document.documentElement.classList.add('motion-ready');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
