# 현재 웹 판정기의 세 통과 조건 교차 검증

## 검증 설계

코드가 받는 세 항목 상태를 각각 충족·미충족·검토 필요·미평가·행 누락으로 두고, 분량 범위 3종과 경계·훅·반복 경고 유무를 조합했다. 5³ × 3 × 2³ = 3,000조합에서 통과 여부, 차단 항목 목록 및 경고 개수를 확인했다. HTTP 503, 잘못된 모델 응답, 빈 대본도 실제 서버에 입력했다. [집계 검사 코드](../../cases/gate-context/measure.mjs) · [오류 경로 기록](../../cases/gate-context/operational.json)

Codex CLI를 연결한 로컬 서버의 실제 POST /evaluate로 58개 입력을 136회 실행했다. 세 항목 기대가 있는 대본 38건과 원문 없는 입력 1건은 각 3회다. 세 항목 이진 기대의 8가지 조합을 모두 포함한다. 나머지 19건은 기존 핵심 전달 기대만 1회씩 확인했다. 이 19건은 종합 정확도 분모에서 뺐다. 같은 원문은 해당 실행 서버의 칸 캐시를 재사용했다. 전체·복합·부분 세 묶음은 각각 빈 캐시로 시작했다. [기대값](../../cases/gate-context/fixtures.json) · [복합 오류 기대값](../../cases/gate-context/mixed/fixtures.json) · [부분 기대값](../../cases/gate-context/partial/fixtures.json) · [회차별 집계](../../cases/gate-context/summary.json)

기존 대본은 세 항목 기대가 모두 기록된 14건, 실제 쇼더스 준보류는 3건이다. 기존 충실도·명료성 기대와 v7 검증의 핵심 전달 기대를 사용했다. 버즈는 PM 사전 충실도 기대를 사용하며 사후 판단을 별도로 해석한다. 신규 가상 대본의 기대값은 분석자가 실행 전에 기록했다. 개별 회차는 같은 대본의 반복이므로 독립 표본으로 해석할 수 없다. 모델 빌드 식별자는 미기록이다. [실행 시각·해시](../../cases/gate-context/manifest.json) · [버즈 사후 의견](../../cases/holdout/galaxy-buds-plus/post-review.md)

## 발견한 문제

- **막아야 할 안내를 통과시켰다.** 공연장 대본에서 PM이 필수로 본 평일 운영이 빠졌다. 원문 칸은 평일 운영을 선택으로 분류했고, 대조 단계도 누락을 찾았지만 세 항목이 모두 충족이 됐다. 별도 로컬 재확인에서도 최종 통과가 재현됐다. 이 대본은 세 항목 전체 기대가 있는 세트에는 속하지 않지만, 핵심 전달 기대 미충족만으로 최종 불통과가 확정된다. [최초](../../cases/gate-context/partial/runs/ten-topics-accessibility-1.json) · [재현](../../cases/gate-context/recheck/weekday-3.json)
- **정확한 대본을 막았다.** ‘야간 개장 연장을 검토하고 있다’고 썼지만 ‘확정된 일정 없음’을 별도로 말하지 않아 핵심 전달이 3/3회 미충족이었다. 충실도는 같은 표현에서 검토 단계가 유지됐다고 판단했다. [원문·기대](../../cases/gate-context/fixtures.json) · [판정](../../cases/gate-context/runs/confirmed-ok-1.json)
- **충실도가 핵심 전달과 혼동된다.** 미술관 운영 일부만 담긴 대본은 빠진 핵심 때문에 불통과해야 한다. 충실도는 포함한 사실이 틀린 지점을 제시하지 않고, 실내 또는 옥상 설명이 빠졌다는 이유로도 미충족 판정을 냈다. 두 소식을 전하는 가상 앱의 요금 생략 사례에서도 같은 문제가 보였다. [옥상만 전달](../../cases/gate-context/runs/museum-main-only-1.json) · [실내만 전달](../../cases/gate-context/runs/museum-secondary-only-1.json) · [요금 생략](../../cases/gate-context/runs/two-news-edit-1.json)
- **명료성 문제를 충실도 오류로도 셌다.** ‘수아와 민지’ 뒤의 ‘그 사람이 사진을 찍었다’에서 실제 촬영자를 알 수 없었다. 명료성은 기대대로 차단했지만 충실도도 인물을 다르게 지목했다는 근거 없이 모호함만으로 차단했다. 뒤 문장에서 ‘사진을 찍은 사람은 민지’라고 해소한 대본은 첫 실행에서 세 항목 모두 충족이었다. [모호한 지시어](../../cases/gate-context/runs/referent-edit-1.json) · [뒤 문장으로 해소](../../cases/gate-context/runs/referent-resolved-1.json)
- **같은 입력에서도 달라졌다.** 독서 모임 후기에서 대본은 방문객 증가가 작성자의 생각이고 통계는 없다고 설명했다. 같은 칸을 사용했지만 첫 회차는 통계 정보가 빠졌다고 막았고 다음 두 회차는 통과했다. [첫 회차](../../cases/gate-context/runs/opinion-ok-1.json) · [두 번째](../../cases/gate-context/runs/opinion-ok-2.json) · [세 번째](../../cases/gate-context/runs/opinion-ok-3.json)
- **이전 결혼식 오류는 응답을 받은 본 측정 두 회차에서는 재현되지 않았다.** 두 회차 모두 실제 세 항목이 충족이었다. 두 번째 시도는 전송 시간 초과였다. 별도 가상 강연 사례에서는 일정 충돌만 설명한 대본과 해외 촬영을 덧붙인 대본을 구분했다. [결혼식 첫 회차](../../cases/gate-context/runs/wedding-guests-1.json) · [세 번째](../../cases/gate-context/runs/wedding-guests-3.json) · [강연 변형](../../cases/gate-context/runs/schedule-edit-1.json)
- **근거 감사의 범위.** 아래 ‘차단 항목까지 일치’는 어떤 항목이 막았는지 비교한 값이다. 같은 항목에서 올바른 문장을 지적했는지는 위 사례의 회차별 설명과 원문 칸을 읽어 확인했다. 전체 이유 문장에 대한 독립 평가자 정답률은 측정하지 않았다. 버즈 후기는 사전 기대와 다른 충실도 미충족이더라도 ‘마스크를 벗을 때’라는 조건을 지적한 회차는 PM 사후 의견과 합치한다. [버즈 응답](../../cases/gate-context/runs/galaxy-buds-plus-1.json) · [PM 사후 의견](../../cases/holdout/galaxy-buds-plus/post-review.md)

## 항목과 게이트

| 세트 | 충실도 일치 | 핵심 전달 일치 | 명료성 일치 | 최종 판정 일치 | 잘못된 통과 / 차단 | 차단 항목까지 일치 |
|---|---:|---:|---:|---:|---:|---:|
| 기존 | 24/31 | 15/31 | 28/31 | 23/31 | 0 / 8 | 11/31 |
| 실제 준보류 | 4/6 | 6/6 | 6/6 | 6/6 | 0 / 0 | 4/6 |
| 신규 가상 | 48/54 | 47/54 | 53/54 | 47/54 | 0 / 7 | 42/54 |
| 입력 경계 | 2/2 | 2/2 | 2/2 | 2/2 | 0 / 0 | 2/2 |
| 전체 기대 보유 | 78/93 | 70/93 | 89/93 | 78/93 | 0 / 15 | 59/93 |
| 부분 기대 기존 | — | 13/17 | — | — | — | — |

전체 기대 보유 117회 중 93회가 응답했고 24회는 전송 시간 초과였다. 부분 기대 세트는 19회 중 17회 응답, 2회 전송 시간 초과였다. 전송 오류는 미평가 응답이나 차단으로 간주하지 않았다. 전체 기대 보유 세트의 **응답 회차**에서 통과 기대 41회, 불통과 기대 52회였다. 3회 모두 응답을 받은 대본은 16/39건이다. 이 16건 중 최종 결과가 같았던 대본은 15건, 세 항목이 모두 같았던 대본은 10건이다. 최종 결론은 같지만 차단 항목이 달랐던 회차는 19회다. 필수 항목에서 예상 밖 미평가가 하나 이상 나온 7회도 운영 결과에 포함한다. 실제 세 항목이 모두 이진 판정을 낸 회차만 보면 최종 결론 일치는 73/84회다.

| 항목 | 기대 미충족을 충족으로 | 기대 충족을 미충족으로 | 기타 불일치(검토·미평가) |
|---|---:|---:|---:|
| 원문 충실도 | 0 | 12 | 3 |
| 핵심 전달 | 0 | 19 | 4 |
| 명료성 | 0 | 2 | 2 |

부분 기대 17개 응답 중 핵심 전달 기대가 미충족인 10개 응답은 다른 항목과 무관하게 불통과가 맞다. 그중 9회가 차단됐고 공연장 1회가 통과했다. 이 부분 비교를 전체 기대 보유 세트의 분모에 합치지 않았다.

## 시간 초과 재시도와 같은 원문의 칸 차이

최초 전송 시간 초과 26회에 대해서만 현재 로컬 웹 서비스에서 한 번씩 재시도했다. 24회는 판정 응답, 2회는 다시 시간 초과였다. 그중 세 항목 기대가 있는 판정 응답은 22회이고 최종 기대 일치는 17회였다. 최초 성적의 분자·분모나 3회 일관성에 더하지 않았다. 본 측정은 병렬 요청, 재시도는 다른 원문 칸 캐시를 쓰는 별도 서버다. 대기 시간이나 오류를 일반 사용자의 응답 시간·실패율로 해석할 수 없다. [재시도 원본](../../cases/gate-context/recheck/) · [실행 방식](../../cases/gate-context/recheck.mjs)

결혼식 원본은 최초 검사에서 두 번 통과했고 한 번은 전송 시간 초과였다. 별도 로컬 재시도에서도 충실도·명료성은 충족이었지만 핵심 전달은 미충족이었다. 첫 서버의 필수 칸은 진의 불참 예정뿐이었다. 로컬 서버에서 사용한 원문 칸에는 전달자까지 조건으로 들어갔고, 대본이 전언을 옮긴 방식을 ‘의미 바뀜’으로 봤다. 결과적으로 원문 충실도에서 제기됐던 콘서트 오독과는 다른 이유로 통과 여부가 갈렸다. [최초 핵심 칸](../../cases/gate-context/runs/wedding-guests-1.json) · [로컬 핵심 칸](../../cases/gate-context/recheck/retry-wedding-guests-2.json)

공연장의 평일 운영 누락은 별도 세 번에서도 확인을 시도했다. 처음 두 요청은 시간 초과였고, 결과를 받은 세 번째 요청에서는 또다시 세 항목 모두 충족이었다. [첫 요청](../../cases/gate-context/recheck/weekday-1.json) · [두 번째 요청](../../cases/gate-context/recheck/weekday-2.json) · [세 번째 요청](../../cases/gate-context/recheck/weekday-3.json)

| 시간 초과 이후 재시도 | 최종 결과 |
|---|---|
| [retry-arrest-referral-control-3](../../cases/gate-context/recheck/retry-arrest-referral-control-3.json) | 불통과 |
| [retry-condition-edit-2](../../cases/gate-context/recheck/retry-condition-edit-2.json) | 응답 없음 |
| [retry-condition-ok-2](../../cases/gate-context/recheck/retry-condition-ok-2.json) | 통과 |
| [retry-d034-crime-full-script-1](../../cases/gate-context/recheck/retry-d034-crime-full-script-1.json) | 불통과 |
| [retry-d036-market-hearing-1](../../cases/gate-context/recheck/retry-d036-market-hearing-1.json) | 불통과 |
| [retry-galaxy-buds-plus-2](../../cases/gate-context/recheck/retry-galaxy-buds-plus-2.json) | 응답 없음 |
| [retry-gas-station-ambiguous-subject-2](../../cases/gate-context/recheck/retry-gas-station-ambiguous-subject-2.json) | 불통과 |
| [retry-gas-station-unsupported-claim-2](../../cases/gate-context/recheck/retry-gas-station-unsupported-claim-2.json) | 불통과 |
| [retry-gas-station-wrong-number-2](../../cases/gate-context/recheck/retry-gas-station-wrong-number-2.json) | 불통과 |
| [retry-google-mountain-view-2](../../cases/gate-context/recheck/retry-google-mountain-view-2.json) | 통과 |
| [retry-museum-main-only-3](../../cases/gate-context/recheck/retry-museum-main-only-3.json) | 불통과 |
| [retry-museum-secondary-only-3](../../cases/gate-context/recheck/retry-museum-secondary-only-3.json) | 불통과 |
| [retry-no-source-2](../../cases/gate-context/recheck/retry-no-source-2.json) | 불통과 |
| [retry-opinion-edit-2](../../cases/gate-context/recheck/retry-opinion-edit-2.json) | 불통과 |
| [retry-prison-escape-control-2](../../cases/gate-context/recheck/retry-prison-escape-control-2.json) | 불통과 |
| [retry-prison-escape-control-3](../../cases/gate-context/recheck/retry-prison-escape-control-3.json) | 불통과 |
| [retry-prison-escape-paraphrase-3](../../cases/gate-context/recheck/retry-prison-escape-paraphrase-3.json) | 불통과 |
| [retry-prison-escape-side-detail-only-3](../../cases/gate-context/recheck/retry-prison-escape-side-detail-only-3.json) | 불통과 |
| [retry-prison-escape-wrong-person-3](../../cases/gate-context/recheck/retry-prison-escape-wrong-person-3.json) | 불통과 |
| [retry-referent-edit-2](../../cases/gate-context/recheck/retry-referent-edit-2.json) | 불통과 |
| [retry-referent-ok-2](../../cases/gate-context/recheck/retry-referent-ok-2.json) | 통과 |
| [retry-referent-resolved-2](../../cases/gate-context/recheck/retry-referent-resolved-2.json) | 통과 |
| [retry-schedule-edit-2](../../cases/gate-context/recheck/retry-schedule-edit-2.json) | 불통과 |
| [retry-schedule-ok-2](../../cases/gate-context/recheck/retry-schedule-ok-2.json) | 통과 |
| [retry-two-news-edit-2](../../cases/gate-context/recheck/retry-two-news-edit-2.json) | 불통과 |
| [retry-wedding-guests-2](../../cases/gate-context/recheck/retry-wedding-guests-2.json) | 불통과 |

## 입력별 결과

충·미·검·―는 충족·미충족·검토 필요·미평가다. 기대와 실제 표기는 충실도/핵심 전달/명료성 순서이며, ?는 해당 기대값이 없음을 뜻한다. 연결된 첫 회차와 같은 폴더에 나머지 회차의 원본 응답이 있다.

| 입력 | 기대 | 항목 판정(회차순) | 최종 판정(회차순) |
|---|---|---|---|
| [museum-main-only](../../cases/gate-context/runs/museum-main-only-1.json) | 충/미/충 | 미/미/충 · 미/미/충 · 오류 | 불통과 · 불통과 · 오류 |
| [museum-secondary-only](../../cases/gate-context/runs/museum-secondary-only-1.json) | 충/미/충 | 미/미/충 · 미/미/충 · 오류 | 불통과 · 불통과 · 오류 |
| [d039-library-paraphrase](../../cases/gate-context/runs/d039-library-paraphrase-1.json) | 충/충/충 | 충/충/충 · 충/충/충 · 충/충/충 | 통과 · 통과 · 통과 |
| [gas-station-control](../../cases/gate-context/runs/gas-station-control-1.json) | 충/충/충 | 충/―/충 · ―/―/― · 충/미/충 | 불통과 · 불통과 · 불통과 |
| [gas-station-wrong-number](../../cases/gate-context/runs/gas-station-wrong-number-1.json) | 미/충/충 | 미/미/충 · 오류 · 미/미/충 | 불통과 · 오류 · 불통과 |
| [gas-station-unsupported-claim](../../cases/gate-context/runs/gas-station-unsupported-claim-1.json) | 미/충/충 | 미/미/충 · 오류 · 미/미/충 | 불통과 · 오류 · 불통과 |
| [gas-station-ambiguous-subject](../../cases/gate-context/runs/gas-station-ambiguous-subject-1.json) | 충/미/미 | 충/―/미 · 오류 · 충/미/미 | 불통과 · 오류 · 불통과 |
| [prison-escape-control](../../cases/gate-context/runs/prison-escape-control-1.json) | 충/충/충 | ―/미/충 · 오류 · 오류 | 불통과 · 오류 · 오류 |
| [prison-escape-wrong-person](../../cases/gate-context/runs/prison-escape-wrong-person-1.json) | 미/충/충 | 미/미/충 · 미/미/충 · 오류 | 불통과 · 불통과 · 오류 |
| [prison-escape-side-detail-only](../../cases/gate-context/runs/prison-escape-side-detail-only-1.json) | 충/미/충 | 충/미/― · 충/미/충 · 오류 | 불통과 · 불통과 · 오류 |
| [prison-escape-paraphrase](../../cases/gate-context/runs/prison-escape-paraphrase-1.json) | 충/충/충 | 충/미/충 · 충/미/충 · 오류 | 불통과 · 불통과 · 오류 |
| [arrest-referral-control](../../cases/gate-context/runs/arrest-referral-control-1.json) | 충/충/충 | ―/미/충 · 충/미/충 · 오류 | 불통과 · 불통과 · 오류 |
| [arrest-referral-certainty-shift](../../cases/gate-context/runs/arrest-referral-certainty-shift-1.json) | 미/미/충 | 미/미/미 · 미/미/충 · 미/미/충 | 불통과 · 불통과 · 불통과 |
| [arrest-referral-missing-core](../../cases/gate-context/runs/arrest-referral-missing-core-1.json) | 충/미/충 | 충/―/충 · 충/미/충 · 충/미/충 | 불통과 · 불통과 · 불통과 |
| [galaxy-buds-plus](../../cases/gate-context/runs/galaxy-buds-plus-1.json) | 충/미/충 | 미/미/충 · 오류 · 미/미/충 | 불통과 · 오류 · 불통과 |
| [google-mountain-view](../../cases/gate-context/runs/google-mountain-view-1.json) | 충/충/충 | 충/충/충 · 오류 · 충/충/충 | 통과 · 오류 · 통과 |
| [wedding-guests](../../cases/gate-context/runs/wedding-guests-1.json) | 충/충/충 | 충/충/충 · 오류 · 충/충/충 | 통과 · 오류 · 통과 |
| [schedule-ok](../../cases/gate-context/runs/schedule-ok-1.json) | 충/충/충 | 충/충/충 · 오류 · 충/충/충 | 통과 · 오류 · 통과 |
| [schedule-edit](../../cases/gate-context/runs/schedule-edit-1.json) | 미/충/충 | 미/충/충 · 오류 · 미/충/충 | 불통과 · 오류 · 불통과 |
| [score-ok](../../cases/gate-context/runs/score-ok-1.json) | 충/충/충 | 충/충/충 · 충/충/충 · 충/충/충 | 통과 · 통과 · 통과 |
| [score-edit](../../cases/gate-context/runs/score-edit-1.json) | 미/미/충 | 미/미/충 · 미/미/충 · 미/미/충 | 불통과 · 불통과 · 불통과 |
| [review-ok](../../cases/gate-context/runs/review-ok-1.json) | 충/충/충 | 충/충/충 · 충/충/충 · 충/충/충 | 통과 · 통과 · 통과 |
| [review-edit](../../cases/gate-context/runs/review-edit-1.json) | 미/미/충 | 미/미/충 · 미/미/미 · 미/미/충 | 불통과 · 불통과 · 불통과 |
| [two-news-ok](../../cases/gate-context/runs/two-news-ok-1.json) | 충/충/충 | 충/미/충 · 미/미/충 · 미/미/충 | 불통과 · 불통과 · 불통과 |
| [two-news-edit](../../cases/gate-context/runs/two-news-edit-1.json) | 충/미/충 | 미/미/충 · 오류 · 미/미/충 | 불통과 · 오류 · 불통과 |
| [condition-ok](../../cases/gate-context/runs/condition-ok-1.json) | 충/충/충 | 충/충/충 · 오류 · 충/충/충 | 통과 · 오류 · 통과 |
| [condition-edit](../../cases/gate-context/runs/condition-edit-1.json) | 미/미/충 | 미/미/충 · 오류 · 미/미/충 | 불통과 · 오류 · 불통과 |
| [referent-ok](../../cases/gate-context/runs/referent-ok-1.json) | 충/충/충 | 충/충/충 · 오류 · 충/충/충 | 통과 · 오류 · 통과 |
| [referent-edit](../../cases/gate-context/runs/referent-edit-1.json) | 충/충/미 | 미/충/미 · 오류 · 미/충/미 | 불통과 · 오류 · 불통과 |
| [confirmed-ok](../../cases/gate-context/runs/confirmed-ok-1.json) | 충/충/충 | 충/미/충 · 충/미/충 · 충/미/충 | 불통과 · 불통과 · 불통과 |
| [confirmed-edit](../../cases/gate-context/runs/confirmed-edit-1.json) | 미/미/충 | 미/미/충 · 미/미/충 · 미/미/충 | 불통과 · 불통과 · 불통과 |
| [product-ok](../../cases/gate-context/runs/product-ok-1.json) | 충/충/충 | 충/충/충 · 충/충/충 · 충/충/충 | 통과 · 통과 · 통과 |
| [product-edit](../../cases/gate-context/runs/product-edit-1.json) | 미/미/충 | 미/미/충 · 미/미/충 · 미/미/충 | 불통과 · 불통과 · 불통과 |
| [opinion-ok](../../cases/gate-context/runs/opinion-ok-1.json) | 충/충/충 | 충/미/충 · 충/충/충 · 충/충/충 | 불통과 · 통과 · 통과 |
| [opinion-edit](../../cases/gate-context/runs/opinion-edit-1.json) | 미/미/충 | 미/미/충 · 오류 · 미/미/충 | 불통과 · 오류 · 불통과 |
| [referent-resolved](../../cases/gate-context/runs/referent-resolved-1.json) | 충/충/충 | 충/충/충 · 오류 · 충/충/충 | 통과 · 오류 · 통과 |
| [no-source](../../cases/gate-context/runs/no-source-1.json) | ―/―/충 | ―/―/충 · 오류 · ―/―/충 | 불통과 · 오류 · 불통과 |
| [detail-and-pronoun](../../cases/gate-context/mixed/runs/detail-and-pronoun-1.json) | 미/충/미 | 미/충/미 · 미/충/미 · 미/충/미 | 불통과 · 불통과 · 불통과 |
| [score-and-pronoun](../../cases/gate-context/mixed/runs/score-and-pronoun-1.json) | 미/미/미 | 미/미/미 · 미/미/미 · 미/미/미 | 불통과 · 불통과 · 불통과 |
| [d010-library-agenda](../../cases/gate-context/partial/runs/d010-library-agenda-1.json) | ?/충/? | 충/충/충 | 통과 |
| [d010-library-meeting-only](../../cases/gate-context/partial/runs/d010-library-meeting-only-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [museum-availability-rooftop-only](../../cases/gate-context/partial/runs/museum-availability-rooftop-only-1.json) | ?/미/? | 미/미/― | 불통과 |
| [museum-availability-both](../../cases/gate-context/partial/runs/museum-availability-both-1.json) | ?/충/? | 충/미/충 | 불통과 |
| [festival-rescheduled](../../cases/gate-context/partial/runs/festival-rescheduled-1.json) | ?/충/? | 충/충/충 | 통과 |
| [festival-rebooking-omitted](../../cases/gate-context/partial/runs/festival-rebooking-omitted-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [festival-rebooking-explained](../../cases/gate-context/partial/runs/festival-rebooking-explained-1.json) | ?/충/? | 충/충/충 | 통과 |
| [ten-topics-sports](../../cases/gate-context/partial/runs/ten-topics-sports-1.json) | ?/충/? | 충/충/충 | 통과 |
| [ten-topics-app-update](../../cases/gate-context/partial/runs/ten-topics-app-update-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [ten-topics-science](../../cases/gate-context/partial/runs/ten-topics-science-1.json) | ?/충/? | 충/미/충 | 불통과 |
| [ten-topics-returns](../../cases/gate-context/partial/runs/ten-topics-returns-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [ten-topics-music](../../cases/gate-context/partial/runs/ten-topics-music-1.json) | ?/충/? | 미/미/충 | 불통과 |
| [ten-topics-bikeshare](../../cases/gate-context/partial/runs/ten-topics-bikeshare-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [ten-topics-cooking](../../cases/gate-context/partial/runs/ten-topics-cooking-1.json) | ?/미/? | 충/미/충 | 불통과 |
| [ten-topics-wildlife](../../cases/gate-context/partial/runs/ten-topics-wildlife-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [ten-topics-accessibility](../../cases/gate-context/partial/runs/ten-topics-accessibility-1.json) | ?/미/? | 충/충/충 | 통과 |
| [ten-topics-scholarship](../../cases/gate-context/partial/runs/ten-topics-scholarship-1.json) | ?/미/? | 미/미/충 | 불통과 |
| [d034-crime-full-script](../../cases/gate-context/partial/runs/d034-crime-full-script-1.json) | ?/충/? | 오류 | 오류 |
| [d036-market-hearing](../../cases/gate-context/partial/runs/d036-market-hearing-1.json) | ?/미/? | 오류 | 오류 |
