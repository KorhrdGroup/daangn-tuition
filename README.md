# daangn-tuition

한평생원격교육원 사회복지사 2급 — **수강료 공개 랜딩** (2026-12-09 마케팅 요청, 이사님 확인)

"수강료를 공개하면 문의가 오는지, 등록률까지" 보기 위한 별도 사이트입니다. 화면은 문자랜딩([daangn-message](https://github.com/KorhrdGroup/daangn-message))과 같고, 흐름만 다릅니다.

1. 최종학력 선택 (수강 경험 질문 없음)
2. 학력별 기간·비용 공개 → **지금 신청하기**
3. 상담 신청 (성함·번호·동의) → 오피스 **문의DB** `대분류 당근 · 중분류 수강료오픈` (click_source `당근_수강료오픈`)

신청자 알림톡은 보내지 않습니다. 새 문의 알림(관리자 알림톡·오피스 알림)은 문의DB 트리거가 보냅니다.

## 기간·비용 (사회복지사 2급 패키지) — `lib/options.ts` 의 `PRICES`
| 최종학력 | 기간 | 수강료 | 월 환산 |
|---|---|---|---|
| 고등학교 졸업 | 3~4학기 | 130만원 | 약 54,200원 |
| 전문대 졸업 | 2~3학기 | 80만원 | 약 44,400원 |
| 대학교 졸업 이상 | 2~3학기 | 80만원 | 약 44,400원 |
| 대학 재학·중퇴 / 기타 | 2~4학기 | 80~130만원 | (없음) |

## 파일
| 파일 | 내용 |
|---|---|
| `app/page.tsx` · `components/Landing.tsx` | 랜딩 화면 |
| `components/EstimateForm.tsx` | 학력 선택 → 기간·비용 → 상담 신청 폼 · 팝업 |
| `app/api/lead/route.ts` · `lib/lead.ts` | 접수 API — 입력 검사 · 10분 안 같은 번호 중복 방지 · 문의DB 저장 |
| `lib/options.ts` | 학력 선택지 · 기간·비용 |
| `lib/config.ts` | 폼 설정 (운영 주체 · 동의 문구 버전) |
| `app/layout.tsx` | 제목 · 미리보기(og) · 사이트 주소(`SITE_URL`) · 당근 전환 추적 코드(`KARROT_PIXEL_ID`, 비어 있으면 꺼짐) |

## 내 컴퓨터에서 보기
```bash
npm install
cp .env.local.example .env.local   # 값은 직접 넣는다
npm run dev                        # http://localhost:3000
```
⚠️ 환경변수를 넣은 컴퓨터에서 신청하면 **실제 오피스 문의DB에 저장되고 관리자 알림이 간다.** 시험할 때는 이름에 "테스트"를 넣고 끝나면 지운다.

## 배포 (Vercel · 회사 계정 KorhrdGroup)
1. Vercel 에서 이 저장소 Import — Framework 는 Next.js 로 자동 인식
2. Environment Variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
3. 정해진 주소로 `app/layout.tsx` 의 `SITE_URL` 을 맞춘다 (당근 채팅 미리보기 사진)
