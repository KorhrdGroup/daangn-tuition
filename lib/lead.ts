/**
 * 사회복지사 2급 수강료 공개 랜딩 접수 — 2026-12-09 마케팅 요청 "수강료 오픈 시 문의가 오는지, 등록률까지 파악"
 *
 *   daangn-message(문자랜딩)와 같은 화면에서, 최종학력을 고르면 기간·비용을 바로 보여 주고 '지금 신청하기'로 상담 신청을 받는다.
 *   받은 정보는 한평생 오피스 문의DB(hakjeom_consultations)에
 *   대분류 '당근' · 중분류 '수강료오픈' (click_source = '당근_수강료오픈') 으로 넣는다 — 문자랜딩과 나눠서 문의 수 · 등록률을 본다.
 *   새 문의 알림(관리자 알림톡 · 오피스 알림)은 DB 트리거가 보낸다 — 여기서 따로 보내지 않는다. 신청자 알림톡은 보내지 않는다(이사님 확인).
 *
 * 환경변수 (.env.local / Vercel 설정 — 코드에 넣지 않는다)
 *   SUPABASE_URL                오피스 Supabase 주소
 *   SUPABASE_SERVICE_ROLE_KEY   서버 전용 키
 */

import { EDUCATION_OPTIONS, PRICES, type Education } from '@/lib/options';
import { PHONE_PATTERN, formatPhone } from '@/lib/phone';

/** 오피스 문의DB(hakjeom_consultations)에 넣는 행 — 오피스 쪽 컬럼 이름 그대로 */
export type ConsultationRow = {
  name: string;
  contact: string;
  education: string;
  hope_course: string;
  reason: string;
  /** 오피스 문의DB 목록의 '메모' 칸 — 신청자가 화면에서 본 기간·비용 */
  memo: string;
  click_source: string;
  status: string;
  /** 광고성 정보 수신 동의 (정보통신망법 제50조) — 동의했을 때만 참, 동의 시각을 같이 남긴다 */
  marketing_agreed: boolean;
  marketing_agreed_at: string | null;
};

export const CLICK_SOURCE = '당근_수강료오픈';
/** 같은 번호로 이 시간 안에 다시 오면 새로 넣지 않는다 (두 번 누르기 · 새로고침 · 재시도) */
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** 문의DB 학력 칸 — 오피스에 이미 쓰는 표기에 맞춘다 */
const EDUCATION_DB: Record<Education, string> = {
  high_school: '고등학교 졸업',
  college: '전문대 졸업',
  university: '대학교 졸업',
  other: '대학 재학·중퇴 / 기타',
};

const isEducation = (v: string): v is Education => EDUCATION_OPTIONS.some((o) => o.value === v);

/** 신청자가 본 기간·비용 한 줄 — 문의DB 메모 · 사유에 남긴다 */
export const priceLine = (education: Education) => {
  const p = PRICES[education];
  return `${p.period} / ${p.cost}${p.monthly ? ` (월 약 ${p.monthly})` : ''}`;
};

/** 입력 검사 — 화면과 같은 규칙을 서버에서 한 번 더. 문제가 있으면 문구, 없으면 저장할 행 */
export function toConsultation(body: unknown): { row: ConsultationRow; error?: undefined } | { row?: undefined; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const name = String(b.name ?? '').trim();
  const digits = String(b.phone ?? '').replace(/\D/g, '');
  const education = String(b.education ?? '');
  if (name.length < 2 || name.length > 40) return { error: '성함을 확인해 주세요.' };
  if (!PHONE_PATTERN.test(digits)) return { error: '휴대폰 번호를 확인해 주세요.' };
  if (!isEducation(education)) return { error: '최종학력을 선택해 주세요.' };
  if (b.privacyConsent !== true) return { error: '개인정보 수집·이용에 동의해 주세요.' };
  const version = String(b.privacyVersion ?? '').slice(0, 60);
  const marketingAgreed = b.marketingAgreed === true;
  return {
    row: {
      name,
      contact: formatPhone(digits),
      education: EDUCATION_DB[education],
      hope_course: '사회복지사',
      reason: `[당근 수강료 오픈] 사회복지사 2급 패키지 상담 신청 · 본 금액: ${priceLine(education)}${version ? ` · 동의 ${version}` : ''}`,
      memo: `수강료 오픈 랜딩 · 본 금액: ${priceLine(education)}`,
      click_source: CLICK_SOURCE,
      status: '상담대기',
      marketing_agreed: marketingAgreed,
      marketing_agreed_at: marketingAgreed ? new Date().toISOString() : null,
    },
  };
}

/** 문의DB 에 넣는다 — 10분 안 같은 번호면 넣지 않고 성공으로 본다 */
export async function saveLead(row: ConsultationRow): Promise<{ ok: true; duplicate: boolean } | { ok: false; error: string }> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, error: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 없습니다.' };

  const rest = `${url.replace(/\/$/, '')}/rest/v1/hakjeom_consultations`;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const q = new URLSearchParams({
    select: 'id',
    contact: `eq.${row.contact}`,
    click_source: `eq.${row.click_source}`,
    created_at: `gte.${since}`,
    limit: '1',
  });
  const dup = await fetch(`${rest}?${q}`, { headers, cache: 'no-store' });
  const dupRows = dup.ok ? ((await dup.json()) as { id: number }[]) : [];
  if (dupRows.length > 0) {
    // 10분 안 같은 번호 · 같은 유입경로 재신청은 새 줄을 넣지 않는다 — 이번에 광고성 정보 수신에 동의했으면 기존 줄에 동의를 남긴다(동의가 빠지지 않게, 2026-11-13)
    if (row.marketing_agreed) {
      await fetch(`${rest}?id=eq.${dupRows[0].id}&marketing_agreed=eq.false`, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ marketing_agreed: true, marketing_agreed_at: row.marketing_agreed_at }),
        cache: 'no-store',
      }).catch(() => undefined);
    }
    return { ok: true, duplicate: true };
  }

  const saved = await fetch(rest, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify(row),
    cache: 'no-store',
  });
  if (!saved.ok) return { ok: false, error: `저장 실패 ${saved.status}: ${await saved.text()}` };
  return { ok: true, duplicate: false };
}
