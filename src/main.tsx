import { createRoot } from 'react-dom/client';
import App from './App';
import { IS_TAURI } from './platform/tauri';
import './styles.css';

document.documentElement.classList.add(IS_TAURI ? 'desktop' : 'browser');

// без StrictMode: робот создаётся один раз и сам управляет асинхронной инициализацией окна
createRoot(document.getElementById('root')!).render(<App />);
