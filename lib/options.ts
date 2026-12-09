/** 화면에서 고르는 값과 학력별 기간·비용 — 화면(EstimateForm)과 접수 API(lib/lead) 가 같이 쓴다 */

export type Education = 'high_school' | 'college' | 'university' | 'other';

export const EDUCATION_OPTIONS: { value: Education; label: string }[] = [
  { value: 'high_school', label: '고등학교 졸업' },
  { value: 'college', label: '전문대 졸업' },
  { value: 'university', label: '대학교 졸업 이상' },
  { value: 'other', label: '대학 재학·중퇴 / 기타' },
];

export type Price = {
  /** 예상 학습 기간 */
  period: string;
  /** 크게 보여 주는 비용 */
  cost: string;
  /** 작게 보여 주는 월 환산 — 받은 값이 없으면 비운다 */
  monthly?: string;
};

/**
 * 사회복지사 2급 패키지 — 2026-12-09 마케팅 요청 (이사님 확인)
 *   고졸 3~4학기 130만원 · 월 약 54,200원 / 대졸 2~3학기 80만원 · 월 약 44,400원
 *   전문대 졸업 = 대졸과 같음 / 대학 재학·중퇴·기타 2~4학기 80~130만원 (월 환산은 받지 못함)
 */
export const PRICES: Record<Education, Price> = {
  high_school: { period: '3~4학기', cost: '130만원', monthly: '54,200원' },
  college: { period: '2~3학기', cost: '80만원', monthly: '44,400원' },
  university: { period: '2~3학기', cost: '80만원', monthly: '44,400원' },
  other: { period: '2~4학기', cost: '80~130만원' },
};
