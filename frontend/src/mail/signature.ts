// 메일 서명을 본문에 넣는 규칙 (화면 전용, 순수 함수라 시험하기 쉬워요)
// - 새 메일: 빈 본문 아래에 "-- " 줄과 서명
// - 답장·전달: 내가 쓸 자리 바로 아래, 원문 인용(-----Original Message-----)보다 위에 서명
// - 서명이 비었거나 그 경우를 꺼 두었으면 본문을 그대로 둬요. 넣은 뒤에도 본문에서 고치거나 지울 수 있어요.
import type { Signature } from './mailApi';

/** 서명 구분선: 메일 프로그램들이 서명 시작으로 알아보는 "-- "(대시 두 개 + 공백) */
export const SIG_SEP = '-- ';

/** 서명 덩어리 (앞에 빈 줄 둘, 구분선, 서명) */
export function sigBlock(text: string): string {
  return `\n\n${SIG_SEP}\n${text.trim()}`;
}

/**
 * 쓰기 창을 열 때 본문에 서명을 넣어요.
 * @param body  지금 본문 (새 메일이면 '', 답장·전달이면 원문 인용)
 * @param reply 답장·전달이면 true
 */
export function withSignature(body: string, sig: Signature | null, reply: boolean): string {
  if (!sig || !sig.text.trim() || !(reply ? sig.onReply : sig.onNew)) return body;
  // 원문 인용은 '\n\n-----Original…'로 시작해요. 서명을 그 앞에 붙이면 [쓸 자리][서명][인용] 순서가 돼요.
  return sigBlock(sig.text) + body;
}
