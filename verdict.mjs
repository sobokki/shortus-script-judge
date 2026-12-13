// PM 결정 D057. 항목별 모델 응답과 별개로, 내용 세 항목만 내보내기를 막는다.
export function calculateVerdict({checks, length, hook, repetition}) {
  const required = ['원문 충실도', '핵심 전달', '대본의 명료성'];
  const blockedBy = required.filter(name =>
    checks?.find(row => row.criterion === name)?.status !== '충족'
  );
  const warnings = [];
  if (length && ['짧음', '김'].includes(length.relation)) {
    const difference = length.differenceSeconds;
    const display = difference > 0 && difference < 0.05 ? '0.1초 미만' : Number(difference.toFixed(1)) + '초';
    warnings.push(`분량 ${display} ${length.relation}`);
  }
  if (length?.nearBoundary) warnings.push('분량 경계 부근: 실제 시간 확인 필요');
  if (hook?.status === '미충족') warnings.push('첫 장면 훅 미충족');
  if (repetition?.status === '제안 있음') warnings.push('장면 반복 있음');
  return {result: blockedBy.length ? '불통과' : '통과', blockedBy, warnings};
}
