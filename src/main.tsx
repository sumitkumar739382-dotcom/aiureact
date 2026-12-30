import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {tryRecoverFromStaleChunk} from './utils/chunkRecovery';

window.addEventListener('vite:preloadError', (event) => {
  if (tryRecoverFromStaleChunk()) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(<App />);
