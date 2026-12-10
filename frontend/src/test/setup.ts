// 테스트 환경(jsdom)에는 그림 그리기(canvas)가 없어요. 시연 데이터가 영수증 그림을 그릴 때 멈추지 않게 흉내만 내요.
const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
HTMLCanvasElement.prototype.getContext = (() => ctx) as any;
HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AA==';
