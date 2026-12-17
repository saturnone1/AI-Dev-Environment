# OMX 세션 시작 오류 복구

2026-12-04 사용자가 `Workspace already owned by omx`와 이후 `Selected session pointer is identity-indeterminate` 오류를 보고했습니다.

첫 메시지는 실행기 잠금이 이전 프로세스를 아직 실행 중으로 판단할 때 발생합니다. 살아 있는 프로세스의 잠금은 강제로 해제하지 않습니다. 메시지에 PID와 이전 실행 종료를 기다리라는 안내를 추가했습니다.

진단 시 OMX doctor는 선택한 포인터를 stale-dead로 판정했고, 기록된 이전 owner PID는 더 이상 존재하지 않았습니다. OMX 0.22.35의 `recoverDeadSessionPointer`로 정확한 프로젝트 포인터만 quarantine했습니다. 원본 바이트는 `.omx/state/session.json.quarantine.*`에 보존되며 세션 이력, 설정, 인증, 훅 신뢰 값은 변경하지 않았습니다. 복구 후 doctor의 세션 항목은 ptr=absent로 정상화됐습니다.

실행기는 작업 공간 잠금을 얻은 뒤 포인터를 사전 점검합니다. 포인터가 없으면 시작하고, stale-dead이면 업스트림 트랜잭션이 종료 증거·프로젝트 권한·원본 바이트를 재검증한 경우에만 격리한 후 시작합니다. live/usable, identity-indeterminate, foreign-cwd, malformed, PID reused 및 경쟁 중 바뀐 상태는 보존하고 시작을 중단합니다.

Windows·Ubuntu 테스트 각각 25/25 통과. Gitleaks 비밀정보 0개. 실제 사용자 포인터 복구 성공. OMX doctor 19 passed / 2 warnings / 0 failed로, 두 경고는 기존 max_depth=1 정책과 AGENTS 지침 외부화에 대한 검사입니다. 사용자 터미널에서의 재실행 및 훅 신뢰 후 Team 완료는 아직 별도 확인이 필요합니다.
