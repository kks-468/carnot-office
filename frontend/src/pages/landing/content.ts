// 서비스 주소(/) 첫 화면의 소개 문구·화면. 문구를 바꿀 때는 이 파일만 고치면 돼요.
// 화면 이미지는 assets/landing/*.webp — 시연 데이터(가상 기관·사람)로 찍은 실제 화면이에요. 실제 고객 정보는 절대 넣지 마세요.
// 소개에는 지금 실제로 되는 기능만 적어요.
import research from '../../assets/landing/research.webp';
import labor from '../../assets/landing/labor.webp';
import evid from '../../assets/landing/evid.webp';
import team from '../../assets/landing/team.webp';
import proposal from '../../assets/landing/proposal.webp';
import approval from '../../assets/landing/approval.webp';
import mail from '../../assets/landing/mail.webp';
import ccal from '../../assets/landing/ccal.webp';
import acl from '../../assets/landing/acl.webp';

export const HERO = {
  eyebrow: '대학 산학협력단 · 연구 기관을 위한 그룹웨어',
  title: '연구행정,\n한 화면에서 끝내세요',
  desc: '연구비 예산·집행·증빙부터 여러 기관이 함께하는 연구단 과제, 전자결재, 회사 메일까지.\n엑셀과 종이로 나눠 하던 일을 한곳에 모았어요.',
  points: ['비목별 예산·집행 자동 집계', '참여율로 인건비 자동 계산', '아이디@회사도메인 메일'],
};

export type Feature = { key: string; label: string; title: string; desc: string; bullets: string[]; image: string; alt: string };

export const FEATURES: Feature[] = [
  {
    key: 'research',
    label: '연구행정 관리',
    title: '과제 예산과 집행을 한눈에',
    desc: '과제마다 비목별 예산·집행액·잔액·집행률을 자동으로 모아 보여주고, 증빙이 빠진 집행은 바로 표시해요.',
    bullets: ['비목별 집행률·잔액 자동 계산', '증빙 미비 건수 표시', '월별 계획표로 예산 나누기'],
    image: research,
    alt: '과제 비목별 예산·집행 현황 화면',
  },
  {
    key: 'labor',
    label: '인건비',
    title: '참여율만 넣으면 인건비가 계산돼요',
    desc: '참여 인력의 기준 인건비와 참여율로 월 인건비와 연차 계상액을 계산하고, 다른 과제 참여율까지 합쳐 보여줘요.',
    bullets: ['다른 과제까지 합친 총 참여율', '인건비 예산 대비 비율', '현금·현물 구분'],
    image: labor,
    alt: '과제 참여 인력별 참여율·인건비 화면',
  },
  {
    key: 'evid',
    label: '증빙 관리',
    title: '결재가 끝나면 증빙도 이어져요',
    desc: '전자결재로 끝난 품의·출장 문서를 집행 건에 바로 붙이고, 집행마다 필요한 서류가 갖춰졌는지 O·X로 보여줘요.',
    bullets: ['집행 건별 필요 서류 확인', '결재 완료 문서를 집행에 연결', '증빙 미비 건만 골라 보기'],
    image: evid,
    alt: '증빙 관리 화면',
  },
  {
    key: 'team',
    label: '연구단 관리',
    title: '여러 기관 공동 과제도 한곳에서',
    desc: '총괄기관과 참여기관이 같은 과제를 함께 보고, 기관별 예산·집행과 연구 일정을 모아 관리해요.',
    bullets: ['참여기관은 자기 기관 몫만 수정', '1회용 초대번호로 참여기관 초대', '다른 기관 집행은 합계만 공유'],
    image: team,
    alt: '연구단 과제 기관별 예산·집행 화면',
  },
  {
    key: 'proposal',
    label: '연구제안 관리',
    title: '제안서 예산이 그대로 과제가 돼요',
    desc: '제안 단계에서 짠 비목별 예산과 참여 인력이 선정되면 그대로 연구행정 관리로 넘어가요.',
    bullets: ['기관 부담 현금·현물 구분', '참여율로 인건비 자동 계산', '제안 마감일 확인'],
    image: proposal,
    alt: '연구제안 과제 카드 화면',
  },
  {
    key: 'approval',
    label: '전자결재',
    title: '연구비 양식으로 바로 결재',
    desc: '집행 품의·출장 신청·검수 확인서 같은 양식으로 결재를 올리고, 결재할 문서와 올린 문서를 한 화면에서 처리해요.',
    bullets: ['결재선 미리 정해 두기', '결재 대기·기안·반려 문서함', '서명·도장 등록'],
    image: approval,
    alt: '전자결재 홈 화면',
  },
  {
    key: 'mail',
    label: '메일',
    title: '회사 메일도 같은 곳에서',
    desc: '회사 도메인을 연결하면 직원마다 아이디@회사도메인 메일 주소가 생겨요. 직원 계정을 만들면 메일함도 같이 만들어져요.',
    bullets: ['받은·보낸·임시보관·스팸메일함', '답장·전달, 첨부 20MB', '안 읽은 메일 수 표시'],
    image: mail,
    alt: '받은메일함 화면',
  },
  {
    key: 'ccal',
    label: '업무지원',
    title: '휴가·출장·회의를 회사 달력 하나에',
    desc: '연차·반차·외출·출장·회의 일정을 회사 전체가 함께 보고, 매주 업무보고도 같은 곳에서 써요.',
    bullets: ['부서별로 골라 보기', '과제 회의 일정 자동 표시', '주간 업무보고 PDF·CSV'],
    image: ccal,
    alt: '회사일정 달력 화면',
  },
  {
    key: 'acl',
    label: '열람 권한',
    title: '급여와 연구비는 볼 사람만',
    desc: '기관 관리자가 급여 정보와 연구비를 누가 볼지 정해요. 권한이 없는 사람에게는 메뉴와 과제가 아예 보이지 않아요.',
    bullets: ['직위·부서·사람 단위로 지정', '과제별로 따로 정하기', '권한 없는 데이터는 서버가 보내지 않아요'],
    image: acl,
    alt: '열람 권한 설정 화면',
  },
];

export const CTA = {
  title: '도입이 궁금하신가요?',
  desc: '기관 규모와 쓰실 기능에 맞춰 안내해 드려요. 처음 30일은 무료로 써 볼 수 있어요.',
};
