// 앱 시작
// - 백엔드가 있으면(서버 모드): 로그인 상태를 확인하고 서버 데이터를 불러와 저장을 켜요.
// - 백엔드가 없으면(시연 모드): 브라우저 안의 시연 데이터로 동작해요 (저장되지 않아요).
import { S, render } from '../core/state';
import { A } from '../core/actions';
import { seedDemo } from '../core/seed';
import { installEvents } from '../core/events';
import { doLogin } from '../core/org';
import { probe, api } from './api';
import { applyState, clearData, server, startSync } from './sync';
import { installServerActions } from './serverActions';
import { installPwActions } from '../core/pwActions';
import { installAclActions } from '../core/aclActions';
import { installTenantActions } from './tenantActions';
import { initTenant } from './tenant';

export async function boot(): Promise<void> {
  // 화면 상태(메뉴·탭 등)의 기본값은 시연 데이터 만들기에서 함께 정해져요.
  seedDemo();
  const me = import.meta.env.VITE_SERVER === '1' ? await waitForServer() : await probe();
  if (me) {
    server.on = true;
    S.demo = false;
    clearData();
    installServerActions();
    if (me.personId) {
      try {
        applyState(await api('/api/state'));
        doLogin(me.personId);
      } catch {
        clearData();
      }
    }
  } else {
    S.demo = true;
  }
  installAclActions();
  installPwActions();
  installTenantActions();
  await initTenant();
  installEvents();
  startSync();
  render();
  // 시연 중에는 콘솔과 자동 점검에서 쓸 수 있게 열어 둬요.
  if (S.demo || (window as any).__CARNOT_DEBUG__) Object.assign(window, { S, A, render });
}

/**
 * 서버가 꼭 있어야 하는 배포(VITE_SERVER=1: Vercel·Render Docker)에서는 시연 모드로 넘어가지 않고 서버를 기다려요.
 * 무료 서버는 쉬다가 깨는 데 1분쯤 걸려서 그동안 안내를 보여 줘요.
 */
async function waitForServer(): Promise<NonNullable<Awaited<ReturnType<typeof probe>>>> {
  const root = document.getElementById('root');
  const started = Date.now();
  for (let i = 0; ; i++) {
    const me = await probe();
    if (me) {
      if (root) root.textContent = '';
      return me;
    }
    if (root) {
      const s = Math.round((Date.now() - started) / 1000);
      root.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;font:15px/1.6 sans-serif;color:#334;text-align:center;padding:24px">서버를 깨우는 중이에요… (${s}초)<br><span style="color:#778;font-size:13px">오래 쉬었던 서버는 켜지는 데 1분쯤 걸려요. 이 화면을 그대로 두세요.</span></div>`;
    }
    await new Promise((r) => setTimeout(r, Math.min(5000, 1500 + i * 500)));
  }
}
