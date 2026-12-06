import JSZip from 'jszip';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import App from './App';
import { boot } from './platform/boot';

// 증빙 ZIP·A4 PDF 코드가 전역 이름으로 찾는 라이브러리
Object.assign(window, { JSZip, html2canvas, jspdf: { jsPDF } });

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
