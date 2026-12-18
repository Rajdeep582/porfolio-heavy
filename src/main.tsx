import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/tokens.css';
import './styles/global.css';
import './styles/dashboards.css';
import './styles/loader.css';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (!window.location.hash.startsWith('#/project/')) window.scrollTo(0, 0);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
