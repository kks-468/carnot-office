import { createRoot } from 'react-dom/client';
import './styles/app.css';
import App from './App';
import { boot } from './platform/boot';

// 증빙 ZIP·A4 PDF 라이브러리는 쓸 때 받아요 (platform/libs.ts의 loadLibs)

const el = document.getElementById('root')!;
if (/^\/console\/?$/.test(location.pathname)) {
  // Carnot 운영자 콘솔: 고객사 화면과 따로 떠요
  import('./console/ConsoleApp').then(({ default: ConsoleApp }) => createRoot(el).render(<ConsoleApp />));
} else {
  boot().then(() => {
    el.textContent = '';
    createRoot(el).render(<App />);
  });
}
