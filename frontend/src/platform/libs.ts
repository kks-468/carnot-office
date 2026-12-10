// PDF·ZIP을 만들 때만 쓰는 큰 라이브러리(jspdf·html2canvas·jszip, 약 0.84MB)를 처음 화면에 싣지 않고,
// 쓰는 순간 받아서 예전 코드가 찾는 전역 이름(window.JSZip 등)에 붙여요.

let loading: Promise<void> | null = null;

/** PDF·ZIP 도구를 준비해요. 여러 번 불러도 한 번만 받아요. 실패하면 Error('lib')를 던져요(dlErr가 안내). */
export function loadLibs(): Promise<void> {
  if (!loading) {
    loading = Promise.all([import('jszip'), import('html2canvas'), import('jspdf')])
      .then(([z, h, p]) => {
        Object.assign(window, { JSZip: z.default, html2canvas: h.default, jspdf: { jsPDF: p.jsPDF } });
      })
      .catch(() => {
        loading = null;
        throw new Error('lib');
      });
  }
  return loading;
}
