import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

try {
  sessionStorage.removeItem('arcadehub_sw_recover');
} catch {
  // ignore storage errors
}
