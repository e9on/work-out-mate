import { Logo } from './Logo';

/** 앱을 켤 때 보이는 시작 화면. 막대는 진행률이 아니라 CSS 애니메이션이다. */
export function Splash() {
  return (
    <main className="screen splash">
      <div className="splash-center">
        <Logo size={88} />
        <p className="num splash-title">
          WORK OUT <span className="splash-accent">MATE</span>
        </p>
        <p className="label splash-tag">카메라가 세고, 자세를 봅니다</p>
      </div>
      <div className="splash-foot">
        <div className="splash-track" aria-hidden="true">
          <div className="splash-bar" />
        </div>
        <p className="label splash-note" role="status">
          준비하는 중입니다
        </p>
      </div>
    </main>
  );
}
