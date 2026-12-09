'use client';

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { LEAD_FORM_CONFIG, LIVE } from '@/lib/config';
import { EDUCATION_OPTIONS, PRICES, type Education } from '@/lib/options';
import { PHONE_PATTERN, formatPhone } from '@/lib/phone';

/**
 * 수강료 공개 폼 — 1단계(최종학력) → 2단계(학력별 기간·비용 공개 + 지금 신청하기) → 3단계(성함·번호·동의) → 신청 중 팝업 → 완료 화면.
 * daangn-message 의 폼을 바탕으로, 수강 경험 질문을 빼고 기간·비용을 바로 보여 주도록 바꿨다(2026-12-09). 접수는 POST /api/lead (lib/lead.ts).
 */

/** 완료 문구 — [작은 제목, 제목, 설명] */
const OUTCOME_DONE: [string, string, string] = ['상담 신청 완료', '상담 신청이 접수됐어요.', '담당자가 확인한 뒤 연락드려 자세히 안내해 드릴게요. 더 궁금한 점은 당근 채팅으로 남겨주세요.'];

const EDUCATION_LABEL = Object.fromEntries(EDUCATION_OPTIONS.map((o) => [o.value, o.label])) as Record<Education, string>;

/** '…이라면' / '…라면' — 마지막 글자 받침에 맞춘다 (고등학교 졸업이라면 · 대학 재학·중퇴 / 기타라면) */
const withRamyeon = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '이라면' : '라면';
};

type Step = 1 | 2 | 3;
const STEP_LABEL: Record<Step, string> = { 1: '1 / 3 · 최종학력', 2: '2 / 3 · 내 기간·비용', 3: '3 / 3 · 상담 신청' };
const STEP_TITLE_ID: Record<Step, string> = { 1: 'step-one-title', 2: 'step-price-title', 3: 'step-two-title' };

type Outcome = { label: string; title: string; copy: string; preview: boolean };
type Analysis = { state: 'loading' | 'complete' | 'error'; title: string; copy: string; closeLabel: string; showClose: boolean };

const ANALYSIS_LOADING: Analysis = {
  state: 'loading',
  title: '상담 신청 중...',
  copy: LIVE ? '입력하신 내용을 접수하고 있어요.' : '화면 미리보기입니다. 실제 분석이나 접수는 진행되지 않아요.',
  closeLabel: '확인',
  showClose: false,
};

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const newRequestKey = () =>
  typeof globalThis.crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);

export default function EstimateForm() {
  const [step, setStep] = useState<Step>(1);
  const [education, setEducation] = useState<Education | ''>('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  /** 2026-11-25 동의를 개인정보 동의 하나로 통합(그 안에 「개인정보 수집 · 이용 동의」 — 홍보 · 광고성 정보 제공 목적 포함) — 신청하면 광고 수신 동의도 기록 */
  const marketingAgreed = consent;
  const [nameInvalid, setNameInvalid] = useState(false);
  const [phoneInvalid, setPhoneInvalid] = useState(false);
  const [stepOneError, setStepOneError] = useState('');
  const [stepTwoError, setStepTwoError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [analysis, setAnalysis] = useState<Analysis>(ANALYSIS_LOADING);
  /** 단계·결과가 바뀐 뒤 옮길 초점 — 그린 다음에 옮긴다 */
  const [focusTarget, setFocusTarget] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const privacyRef = useRef<HTMLDialogElement>(null);
  const analysisRef = useRef<HTMLDialogElement>(null);
  const analysisCloseRef = useRef<HTMLButtonElement>(null);
  const requestKey = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const outcomeRef = useRef<Outcome | null>(null);
  outcomeRef.current = outcome;

  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus({ preventScroll: true });
    shellRef.current?.scrollIntoView({ block: 'start', behavior: reduceMotion() ? 'instant' : 'smooth' });
    setFocusTarget(null);
  }, [focusTarget]);

  useEffect(() => {
    if (analysis.showClose) analysisCloseRef.current?.focus({ preventScroll: true });
  }, [analysis]);

  const changeStep = (next: Step) => {
    setStep(next);
    setFocusTarget(STEP_TITLE_ID[next]);
  };

  /** 1단계 → 2단계: 최종학력을 골라야 기간·비용이 열린다 */
  const advance = () => {
    if (!education) {
      setStepOneError('최종학력을 선택해 주세요.');
      formRef.current?.querySelector<HTMLInputElement>('[name="education"]')?.focus();
      return;
    }
    setStepOneError('');
    changeStep(2);
  };

  const startAnalysis = () => {
    setAnalysis(ANALYSIS_LOADING);
    analysisRef.current?.showModal();
    document.getElementById('analysis-title')?.focus({ preventScroll: true });
  };

  const finishAnalysis = (title: string, copy: string, failed = false) =>
    setAnalysis({ state: failed ? 'error' : 'complete', title, copy, closeLabel: failed ? '다시 확인하기' : '확인', showClose: true });

  const showOutcome = (next: Outcome) => {
    setOutcome(next);
    setName('');
    setPhone('');
    setConsent(false);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (step === 1) {
      advance();
      return;
    }
    if (step === 2) {
      changeStep(3);
      return;
    }
    const trimmed = name.trim();
    const digits = phone.replace(/\D/g, '');
    if (trimmed.length < 2 || trimmed.length > 40) {
      setStepTwoError('성함을 2자 이상 입력해 주세요.');
      setNameInvalid(true);
      document.getElementById('customer-name')?.focus();
      return;
    }
    if (!PHONE_PATTERN.test(digits)) {
      setStepTwoError('연락받을 수 있는 휴대폰 번호를 확인해 주세요.');
      setPhoneInvalid(true);
      document.getElementById('customer-phone')?.focus();
      return;
    }
    if (!consent) {
      setStepTwoError('상담 신청에 따른 개인정보 수집·이용에 동의해 주세요.');
      document.getElementById('privacy-consent')?.focus();
      return;
    }
    if (honeypotRef.current?.value) return;
    setStepTwoError('');

    const payload = {
      name: trimmed,
      phone: digits,
      education,
      requestedInformation: ['consultation'],
      privacyConsent: true,
      inquiryFollowUpRequested: true,
      marketingAgreed,
      privacyVersion: LEAD_FORM_CONFIG.privacyVersion,
      campaign: LEAD_FORM_CONFIG.campaign,
    };
    submittingRef.current = true;
    setSubmitting(true);
    startAnalysis();
    const minimumDelay = new Promise((resolve) => setTimeout(resolve, 1000));
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!LIVE) {
        await minimumDelay;
        const previewCopy = '화면 체험이 완료됐어요. 입력한 이름·번호는 저장하거나 전송하지 않았어요.';
        showOutcome({ label: '미리보기 완료', title: '완료!', copy: previewCopy, preview: true });
        finishAnalysis('완료!', previewCopy);
        return;
      }
      requestKey.current ||= newRequestKey();
      const controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(LEAD_FORM_CONFIG.endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestKey.current },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as { accepted?: boolean } | null;
      if (!response.ok || !data || data.accepted !== true) {
        throw new Error(response.status === 429 ? 'rate_limit' : 'request_failed');
      }
      const [label, title, copy] = OUTCOME_DONE;
      await minimumDelay;
      showOutcome({ label, title, copy, preview: false });
      finishAnalysis('완료!', `${title} ${copy}`);
      requestKey.current = null;
    } catch (error) {
      await minimumDelay;
      const errorCopy =
        error instanceof Error && error.name === 'AbortError'
          ? '응답이 지연되어 접수 여부를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'
          : error instanceof Error && error.message === 'rate_limit'
            ? '요청이 많아 잠시 후 다시 시도해 주세요.'
            : '접수 결과를 확인하지 못했어요. 잠시 후 다시 시도하거나 당근 채팅으로 문의해 주세요.';
      setStepTwoError(errorCopy);
      finishAnalysis('접수를 확인하지 못했어요.', errorCopy, true);
    } finally {
      clearTimeout(timeout);
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const onPhoneChange = (value: string) => {
    setPhone(formatPhone(value.replace(/\D/g, '').slice(0, 11)));
    setPhoneInvalid(false);
  };

  /** 팝업 바깥(배경)을 누르면 닫는다 — 개인정보 팝업 */
  const onPrivacyClick = (event: MouseEvent<HTMLDialogElement>) => {
    const dialog = event.currentTarget;
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  };

  const onAnalysisClosed = () => {
    if (outcomeRef.current) setFocusTarget('outcome-title');
    else submitRef.current?.focus({ preventScroll: true });
  };

  const restart = () => {
    formRef.current?.reset();
    requestKey.current = null;
    setEducation('');
    setName('');
    setPhone('');
    setConsent(false);
    setOutcome(null);
    setStepOneError('');
    setStepTwoError('');
    setNameInvalid(false);
    setPhoneInvalid(false);
    changeStep(1);
  };

  return (
    <>
      <div className="form-shell" id="form-shell" ref={shellRef}>
        <div className="form-status" id="form-status" hidden={!!outcome}>
          <span className="step-label" id="step-label">
            {STEP_LABEL[step]}
          </span>
          <div className="step-track" aria-hidden="true">
            <span className="active"></span>
            <span className={step >= 2 ? 'active' : undefined}></span>
            <span className={step === 3 ? 'active' : undefined}></span>
          </div>
        </div>
        <form
          id="estimate-form"
          ref={formRef}
          noValidate
          hidden={!!outcome}
          aria-busy={submitting || undefined}
          onSubmit={onSubmit}
          onInput={() => {
            if (!submittingRef.current) requestKey.current = null;
          }}
        >
          <section id="step-one" aria-labelledby="step-one-title" hidden={step !== 1}>
            <h3 id="step-one-title" tabIndex={-1}>최종학력을 알려주세요.</h3>
            <p className="form-intro">학력에 맞는 사회복지사 2급 기간과 비용을 바로 보여드려요.</p>
            <fieldset className="fieldset">
              <legend>최종학력을 선택해 주세요</legend>
              <div className="option-grid">
                {EDUCATION_OPTIONS.map((o) => (
                  <label className="option" key={o.value}>
                    <input type="radio" name="education" value={o.value} required checked={education === o.value} disabled={submitting} onChange={() => setEducation(o.value)} />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="error" id="step-one-error" role="alert" hidden={!stepOneError}>
              {stepOneError}
            </p>
            <div className="form-actions">
              <button type="button" className="button" id="next-step" disabled={submitting} onClick={advance}>
                내 기간·비용 보기
              </button>
            </div>
            <p className="form-hint">선택하면 바로 기간과 비용이 열려요.</p>
          </section>
          <section id="step-price" aria-labelledby="step-price-title" hidden={step !== 2}>
            <h3 id="step-price-title" tabIndex={-1}>{education ? `${EDUCATION_LABEL[education]}${withRamyeon(EDUCATION_LABEL[education])}` : '내 기간·비용'}</h3>
            {education && (
              <div className="price-card">
                <span className="price-package">사회복지사 2급 패키지</span>
                <dl className="price-rows">
                  <div>
                    <dt>예상 학습 기간</dt>
                    <dd className="price-period">{PRICES[education].period}</dd>
                  </div>
                  <div>
                    <dt>수강료</dt>
                    <dd className="price-cost">{PRICES[education].cost}</dd>
                  </div>
                </dl>
                {PRICES[education].monthly && <p className="price-monthly">월 환산 시 약 {PRICES[education].monthly}</p>}
              </div>
            )}
            <p className="price-note">이미 이수한 과목, 수강·실습 일정에 따라 기간과 비용이 달라질 수 있어요. 정확한 내용은 상담에서 확인해 드려요.</p>
            <div className="form-actions">
              <button type="button" className="button secondary" id="price-back" disabled={submitting} onClick={() => changeStep(1)}>
                이전
              </button>
              <button type="button" className="button" id="apply-now" disabled={submitting} onClick={() => changeStep(3)}>
                지금 신청하기
              </button>
            </div>
          </section>
          <section id="step-two" aria-labelledby="step-two-title" hidden={step !== 3}>
            <h3 id="step-two-title" tabIndex={-1}>상담 신청</h3>
            <p className="form-intro">연락받을 정보를 남겨주시면 담당자가 자세히 안내해 드릴게요.</p>
            <div className="selection-summary" id="selection-summary">
              {education && <span>{EDUCATION_LABEL[education]}</span>}
              {education && <span>{PRICES[education].period} · {PRICES[education].cost}</span>}
            </div>
            <p className="preview-notice" id="preview-notice" hidden={LIVE}>
              현재는 미리보기입니다. 입력한 이름·번호는 저장되거나 전송되지 않습니다.
            </p>
            <label className="input-field" htmlFor="customer-name">
              성함
              <input
                className="text-input"
                id="customer-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={40}
                placeholder="성함을 입력해 주세요"
                aria-describedby="step-two-error"
                aria-invalid={nameInvalid || undefined}
                value={name}
                disabled={submitting}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameInvalid(false);
                }}
              />
            </label>
            <label className="input-field" htmlFor="customer-phone">
              휴대폰 번호
              <input
                className="text-input"
                id="customer-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={13}
                placeholder="010-0000-0000"
                aria-describedby="phone-note step-two-error"
                aria-invalid={phoneInvalid || undefined}
                value={phone}
                disabled={submitting}
                onChange={(e) => onPhoneChange(e.target.value)}
              />
            </label>
            <p className="phone-note" id="phone-note">
              ※ 입력하신 휴대폰 번호로 담당자가 연락드립니다. 반드시 실제 사용 중인 번호를 입력해 주세요.
            </p>
            <div className="honeypot" aria-hidden="true">
              <label htmlFor="company-site">
                회사 홈페이지
                <input id="company-site" name="company_site" type="text" tabIndex={-1} autoComplete="off" ref={honeypotRef} />
              </label>
            </div>
            <div className="consents">
              <label className="consent">
                <input type="checkbox" id="privacy-consent" name="privacyConsent" checked={consent} disabled={submitting} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  <b>[필수]</b> 사회복지사 2급 과정 상담 신청에 따른 개인정보 수집·이용 및 담당자의 전화·문자 상담 진행에 동의합니다.
                </span>
              </label>
              <button type="button" className="privacy-link" id="privacy-open" disabled={submitting} onClick={() => privacyRef.current?.showModal()}>
                개인정보 수집·이용 내용 보기
              </button>
            </div>
            <p className="error" id="step-two-error" role="alert" hidden={!stepTwoError}>
              {stepTwoError}
            </p>
            <div className="form-actions">
              <button type="button" className="button secondary" id="previous-step" disabled={submitting} onClick={() => changeStep(2)}>
                이전
              </button>
              <button type="submit" className="button" id="submit-button" ref={submitRef} disabled={submitting}>
                {submitting ? '상담 신청 중…' : '상담 신청하기'}
              </button>
            </div>
            <p className="form-hint" id="submit-hint">
              {LIVE ? '번호를 정확하게 입력해 주세요. 신청해도 결제가 진행되지 않아요.' : '입력 화면을 체험하실 수 있어요. 실제 접수는 되지 않아요.'}
            </p>
          </section>
        </form>
        <section className="outcome" id="outcome" aria-live="polite" hidden={!outcome}>
          <span className="outcome-icon" id="outcome-icon" aria-hidden="true">
            {outcome?.preview ? '✳' : '✓'}
          </span>
          <div className="eyebrow" id="outcome-label">
            {outcome?.label}
          </div>
          <h3 id="outcome-title" tabIndex={-1}>
            {outcome?.title}
          </h3>
          <p id="outcome-copy">{outcome?.copy}</p>
          <button type="button" className="button secondary full" id="restart" onClick={restart}>
            다시 확인하기
          </button>
        </section>
      </div>

      <dialog className="privacy-dialog" id="privacy-dialog" aria-labelledby="privacy-title" ref={privacyRef} onClick={onPrivacyClick}>
        <h2 id="privacy-title">개인정보 수집·이용 안내</h2>
        <p className="preview-notice" id="privacy-preview" hidden={LIVE}>
          미리보기에서는 정보를 수집하지 않습니다. 실제 운영 전 수집 주체와 보유 기간을 확정해야 합니다.
        </p>
        <dl>
          <dt>수집·이용 주체</dt>
          <dd id="privacy-operator">{LIVE ? LEAD_FORM_CONFIG.operatorName : '실제 수집 주체 확인 후 기재'}</dd>
          <dt>수집 항목</dt>
          <dd>
            성함, 휴대폰 번호, 최종학력
          </dd>
          <dt>이용 목적</dt>
          <dd>
            신청하신 사회복지사 과정 상담, 학력에 따른 기간·비용 안내, 문의에 대한 전화·문자 답변과 후속 상담.
          </dd>
          <dt>연락 방법</dt>
          <dd>담당자가 전화 또는 문자로 상담 안내를 드립니다.</dd>
          <dt>동의 거부 안내</dt>
          <dd>
            동의를 거부할 수 있습니다. 거부 시 이 신청서를 통한 상담 신청이 제한됩니다. 이미 신청한 상담의 추가 연락 중단은 연락한 담당자에게 요청하실 수 있습니다.
          </dd>
        </dl>
        <div className="privacy-text">
          <h3>개인정보 수집 · 이용 동의</h3>
          <p>회사는 수집한 개인정보를 다음의 목적을 위해 활용합니다.</p>
          <p>
            학점은행제 교육과정 이용에 필요한 사항 제공 및 안내
            <br />
            신규 서비스 및 연수과정 홍보, 이벤트 및 광고성 정보 제공 및 참여기회 제공
          </p>
          <p>
            수집하는 개인 정보 항목 : 이름, 연락처, 관심과정
            <br />
            보유 및 이용기간 : 신청일 기준 3년 이내
            <br />
            보존근거 : 소비자보호에 관한 법률 시행령 제6조 제3항
          </p>
        </div>
        <form method="dialog">
          <button className="button full">확인했어요</button>
        </form>
      </dialog>

      <dialog
        className="analysis-dialog"
        id="analysis-dialog"
        aria-labelledby="analysis-title"
        aria-describedby="analysis-copy"
        data-state={analysis.state}
        ref={analysisRef}
        onCancel={(e) => {
          if (submittingRef.current) e.preventDefault();
        }}
        onClose={onAnalysisClosed}
      >
        <span className="analysis-preview" id="analysis-preview" hidden={LIVE}>
          미리보기
        </span>
        <div className="analysis-visual" aria-hidden="true">
          <span className="analysis-spinner" id="analysis-spinner" hidden={analysis.state !== 'loading'}></span>
          <span className="analysis-result" id="analysis-result" hidden={analysis.state === 'loading'}>
            {analysis.state === 'error' ? '!' : '✓'}
          </span>
        </div>
        <div role="status" aria-live="polite" aria-atomic="true">
          <h2 id="analysis-title" tabIndex={-1}>
            {analysis.title}
          </h2>
          <p id="analysis-copy">{analysis.copy}</p>
        </div>
        <button type="button" className="button full" id="analysis-close" ref={analysisCloseRef} hidden={!analysis.showClose} onClick={() => analysisRef.current?.close()}>
          {analysis.closeLabel}
        </button>
      </dialog>
    </>
  );
}
