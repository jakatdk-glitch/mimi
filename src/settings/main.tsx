import { createRoot } from 'react-dom/client';
import SettingsApp from './SettingsApp';
import '../styles.css';
import './settings.css';

createRoot(document.getElementById('root')!).render(<SettingsApp />);
