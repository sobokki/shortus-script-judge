# v8 핵심 전달이 놓친 사례를 다른 항목이 막았는가

D059에서 기존 PM 기대가 미충족이고 v8 재집계에서 핵심 전달이 충족인 응답을 모두 골랐다. 최초 검사·일부 기대·재시도를 포함한다. 19회 중 17회는 v7에서 미충족이었고, 공연장 2회는 v7에서도 충족이었다. 회차마다 원본 응답의 충실도와 명료성을 읽어 v8 핵심 전달과 함께 D057 최종 판정을 다시 계산했다. 일부 기대 세트도 실제 세 항목 응답이 있어 최종 판정을 계산할 수 있다. 이는 최종 판정의 PM 기대 일치율이나 독립 대본 수가 아니다. [선별 원자료](../../cases/coverage-primary/recount.json) · [D059 검사 범위](gate-context.md)

| 사례 | 회차·원본 응답 | 핵심 전달 v8 | 충실도 | 명료성 | 최종 판정 재계산 | 분류 |
|---|---|---|---|---|---|---|
| 미술관 · 실내 운영 누락 | [최초 1](../../cases/gate-context/runs/museum-main-only-1.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 미술관 · 실내 운영 누락 | [최초 2](../../cases/gate-context/runs/museum-main-only-2.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 구속 송치 · 범행 동기 확정 | [최초 1](../../cases/gate-context/runs/arrest-referral-certainty-shift-1.json) | 충족 | 미충족 | 미충족 | 불통과 | 틀린 말 |
| 구속 송치 · 범행 동기 확정 | [최초 2](../../cases/gate-context/runs/arrest-referral-certainty-shift-2.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 구속 송치 · 범행 동기 확정 | [최초 3](../../cases/gate-context/runs/arrest-referral-certainty-shift-3.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 이어폰 후기 · 재생 상황 변경 | [최초 1](../../cases/gate-context/runs/review-edit-1.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 이어폰 후기 · 재생 상황 변경 | [최초 2](../../cases/gate-context/runs/review-edit-2.json) | 충족 | 미충족 | 미충족 | 불통과 | 틀린 말 |
| 이어폰 후기 · 재생 상황 변경 | [최초 3](../../cases/gate-context/runs/review-edit-3.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 두 소식 공지 · 요금 인상 누락 | [최초 1](../../cases/gate-context/runs/two-news-edit-1.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 두 소식 공지 · 요금 인상 누락 | [최초 3](../../cases/gate-context/runs/two-news-edit-3.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 탁상등 · 스위치 기본 포함 | [최초 1](../../cases/gate-context/runs/product-edit-1.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 탁상등 · 스위치 기본 포함 | [최초 2](../../cases/gate-context/runs/product-edit-2.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 탁상등 · 스위치 기본 포함 | [최초 3](../../cases/gate-context/runs/product-edit-3.json) | 충족 | 미충족 | 충족 | 불통과 | 틀린 말 |
| 축제 · 재예매 누락 | [일부 기대 1](../../cases/gate-context/partial/runs/festival-rebooking-omitted-1.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 반품 · 앱 코드 누락 | [일부 기대 1](../../cases/gate-context/partial/runs/ten-topics-returns-1.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 공연장 · 평일 운영 누락 | [일부 기대 1](../../cases/gate-context/partial/runs/ten-topics-accessibility-1.json) | 충족 | 충족 | 충족 | 통과 | 말하지 않은 정보 |
| 미술관 · 실내 운영 누락 | [재시도 3](../../cases/gate-context/recheck/retry-museum-main-only-3.json) | 충족 | 충족 | 충족 | 통과 | 말하지 않은 정보 |
| 두 소식 공지 · 요금 인상 누락 | [재시도 2](../../cases/gate-context/recheck/retry-two-news-edit-2.json) | 충족 | 미충족 | 충족 | 불통과 | 말하지 않은 정보 |
| 공연장 · 평일 운영 누락 | [재시도 3](../../cases/gate-context/recheck/weekday-3.json) | 충족 | 충족 | 충족 | 통과 | 말하지 않은 정보 |

**틀린 말.** 범행 동기 확정, 이어폰 재생 상황 변경, 스위치 기본 포함을 충실도가 각각 3/3회 잡아 총 9/9회 불통과했다. 명료성도 그중 2회 미충족이었다. 명료성만으로 막힌 회차는 없었다.

**말하지 않은 정보.** 10회 중 7회 불통과, 3회 통과였다. v7에서 새로 충족으로 바뀐 회차만 세면 8회 중 7회 불통과다. 미술관 재시도 1회와 공연장 2회는 충실도와 명료성 모두 충족이었다. 누락 대본이 막힌 7회 중 충실도가 실제 누락을 이유로 든 것은 6회다. 미술관 최초 2회차의 사유는 ‘보수가 끝나지 않았다’를 ‘보수가 늦어졌다’고 단정했다는 것이었다. 충실도는 대본이 말한 사실의 정확성을 보므로, 누락 자체에 대한 감점은 D059에서 확인한 이중 감점의 부수 효과다.

**제외 범위.** 기존 33건의 v7 실행은 핵심 전달만 측정해 같은 요청의 충실도·명료성 결과가 없다. 다른 시점의 판정을 결합한 D060 최종 판정 재집계는 이번 확인에서 제외했다. [기존 33건의 측정 방식](coverage-primary.md)
