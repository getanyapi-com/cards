import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Home } from './routes/Home';
import { PackPage } from './routes/PackPage';
import './styles.css';

// The app is mounted at /cards on getanyapi.com; the basename keeps every link
// and history entry under that prefix.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/cards">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/:domain" element={<PackPage />} />
        <Route path="/:domain/:date" element={<PackPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
