# 개발 절차

공통 규칙은 AGENTS.md, 모드 판단은 ai-dev-mode, 요구사항·변경 명세는 OpenSpec을 기준으로 합니다.

Standard: 요구사항 확인 → 필요한 만큼 계획 → 구현 → 관련 테스트 → 필요할 때 독립 리뷰 → 확정 결정과 상태 기록.

Deep: OpenSpec 수용 기준·설계 → 구현 → 테스트 → ai-cross-review → 부모의 수정 → 최대 2회 재검토 → 남은 한계 보고.

Superpowers는 고정된 `obra/superpowers` 소스의 다음 절차를 필요할 때 읽어 적용합니다. 전체 플러그인의 자동 트리거는 설치하지 않습니다.

- 계획: `.tools/upstream/superpowers/skills/writing-plans/SKILL.md`
- 원인 분석: `.tools/upstream/superpowers/skills/systematic-debugging/SKILL.md`
- 완료 확인: `.tools/upstream/superpowers/skills/verification-before-completion/SKILL.md`

이 문서들의 자동 에이전트·검토 지시보다 사용자 작업 범위와 AGENTS.md의 실행 제한을 우선합니다. 외부 지침을 복사·수정한 독자 스킬로 배포하지 않고 원본 라이선스와 커밋을 유지합니다.

Autonomous는 같은 절차를 체크포인트로 실행합니다. 60분/10작업 한도, 구독 제한, 승인 경계 또는 해결되지 않는 검증 실패에서 docs/status.md에 상태를 남깁니다. 무한 retry/stop-hook 루프는 사용하지 않습니다.
