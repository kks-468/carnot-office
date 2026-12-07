// 서비스 주소(/) 첫 화면: 왼쪽 소개 + 오른쪽 로그인, 아래로 기능 소개(실제 화면), 도입문의 띠, 바닥글
import type { ReactNode } from 'react';
import { BrandMark } from '../../ui/BrandMark';
import { Btn } from '../../ui/primitives';
import { CTA, FEATURES, HERO, type Feature } from './content';

/** 브라우저 창 모양 틀 안에 화면 캡처를 보여줘요 */
function Screenshot({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="lp-shot">
      <div className="lp-shot-bar" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <img src={src} alt={alt} width={1600} height={1134} loading="lazy" />
    </div>
  );
}

/** 기능 하나: 설명과 화면을 좌우로 (짝수 번째는 좌우를 바꿔 지그재그) */
function FeatureRow({ f, i }: { f: Feature; i: number }) {
  return (
    <section id={`feature-${f.key}`} className={`lp-feat${i % 2 ? ' alt' : ''}`}>
      <div className="lp-wrap lp-feat-grid">
        <div className="lp-feat-text">
          <p className="lp-label">
            <span>{String(i + 1).padStart(2, '0')}</span>
            {f.label}
          </p>
          <h3>{f.title}</h3>
          <p className="lp-desc">{f.desc}</p>
          <ul>
            {f.bullets.map((b) => (
              <li key={b}>
                <span aria-hidden="true">✓</span>
                {b}
              </li>
            ))}
          </ul>
        </div>
        <div className="lp-feat-shot">
          <Screenshot src={f.image} alt={f.alt} />
        </div>
      </div>
    </section>
  );
}

const toLogin = () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(() => document.getElementById('f-l_id')?.focus(), 400);
};

/** 첫 화면 전체. loginBox에 로그인 상자를 넣어요 */
export function LandingPage({ loginBox }: { loginBox: ReactNode }) {
  return (
    <div className="lp">
      <section className="lp-hero">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-text">
            <BrandMark className="lp-brand" />
            <p className="lp-eyebrow">{HERO.eyebrow}</p>
            <h1>{HERO.title}</h1>
            <p className="lp-hero-desc">{HERO.desc}</p>
            <ul className="lp-points">
              {HERO.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className="lp-hero-cta">
              <Btn a="goInquiry" className="btn lp-btn-orange">
                도입문의
              </Btn>
              <a href="#features" className="lp-link">
                기능 둘러보기 →
              </a>
            </div>
          </div>
          <div className="lp-login">{loginBox}</div>
        </div>
        <a href="#features" className="lp-down">
          아래로 내려 기능 둘러보기
          <span aria-hidden="true">⌄</span>
        </a>
      </section>

      <div id="features">
        <section className="lp-toc">
          <div className="lp-wrap">
            <h2>Carnot office로 할 수 있는 일</h2>
            <p>아래 화면은 모두 실제 프로그램 화면이에요. (가상 시연 데이터)</p>
            <nav aria-label="기능 목차">
              {FEATURES.map((f, i) => (
                <a key={f.key} href={`#feature-${f.key}`}>
                  {String(i + 1).padStart(2, '0')} {f.label}
                </a>
              ))}
            </nav>
          </div>
        </section>
        {FEATURES.map((f, i) => (
          <FeatureRow key={f.key} f={f} i={i} />
        ))}
      </div>

      <section className="lp-cta">
        <div className="lp-wrap">
          <h2>{CTA.title}</h2>
          <p>{CTA.desc}</p>
          <div className="lp-cta-btns">
            <Btn a="goInquiry" className="btn lp-btn-orange">
              도입문의 남기기
            </Btn>
            <button type="button" className="btn lp-btn-ghost" onClick={toLogin}>
              로그인하러 가기
            </button>
          </div>
        </div>
      </section>
      <footer className="lp-foot">Carnot office · © 2026 Carnot. All rights reserved.</footer>
    </div>
  );
}
