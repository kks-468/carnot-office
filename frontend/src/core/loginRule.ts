/** 로그인 아이디 규칙: 영문 소문자·숫자·점·밑줄·하이픈 3~40자. 서버 AccountService.LOGIN과 같아요 (최종 확인은 서버). */
export const LOGIN_RE = /^[a-z0-9._-]{3,40}$/;
