import { useEffect, useLayoutEffect } from 'react';
import { pageTitle } from './layout/pageTitle';
import { markMounted, useS } from './core/state';
import { numify } from './core/runtime';
import { DemoBar } from './layout/DemoBar';
import { Shell } from './layout/Shell';
import { LoginPage } from './pages/auth/LoginPage';
import { SignupPage } from './pages/auth/SignupPage';
import { InquiryPage } from './pages/auth/InquiryPage';
import { ModalHost } from './modals/ModalHost';
import { restoreFocus } from './platform/focus';

export default function App() {
  const S = useS();
  // 그린 뒤: 숫자칸에 쉼표 서식을 입히고, 다시 그리면서 잃은 포커스를 돌려놔요.
  useLayoutEffect(() => {
    const root = document.getElementById('root');
    if (root) numify(root);
    restoreFocus();
  });
  useEffect(() => markMounted(), []);
  // 탭 제목: 메뉴·회사가 바뀔 때마다 맞춰요 (layout/pageTitle.ts)
  const title = pageTitle(S);
  useEffect(() => {
    document.title = title;
  }, [title]);
  return (
    <>
      <DemoBar />
      {S.signup ? <SignupPage /> : S.inquiry && !S.auth ? <InquiryPage /> : !S.auth ? <LoginPage /> : <Shell />}
      <ModalHost />
    </>
  );
}
