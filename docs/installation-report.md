# 설치 및 검증 결과

> 초기 구축 기록입니다. 이후 전문가 구성을 적용했으며 현재 설치 상태와 제한은 [전문가 구성](expert-configuration.md)을 기준으로 확인하세요.

기준일: 2026-12-04, Asia/Seoul. Windows 중심·WSL 보조, 최소 기본 구성으로 구축했습니다. 원격 저장소 생성·Push·배포는 하지 않았습니다.

## Windows·WSL 실행 및 인증

Windows와 Ubuntu 24.04에서 Codex 0.146.0·Claude Code 2.1.237을 실행하고 공식 구독 로그인을 확인했습니다. Windows 인증 파일을 WSL로 복사하지 않았습니다. 기존 `gpt-6.1-sol`은 CLI 계정에서 거부되어, 계정 모델 목록과 실제 요청으로 확인한 `gpt-5.6-sol`·High로 변경했습니다.

Windows는 기존 Node 24.16.0·Python 3.13.2·Git 2.51.0·.NET 9/10을 재사용했습니다. WSL에는 독립 Linux Node 24.16.0·Python 3.12·uv 0.13.12·Git·ripgrep·tmux·.NET SDK 10.0.404와 두 CLI를 설치했습니다. Docker/Rancher 배포판은 변경하지 않았습니다.

기존 npm 기본 레지스트리는 응답하지 않는 로컬 Nexus였습니다. 전역 설정은 유지하고 이 환경의 설치 명령에만 공식 레지스트리를 지정했습니다. PATH 변경은 Enter-Environment/Start-Codex의 세션 범위입니다.

## 양방향 연동 및 읽기 전용 리뷰

Windows에서 Claude와 Codex 모두 심어둔 결함을 찾아냈습니다. WSL에서도 두 검토자 모두 실제 리뷰를 완료하고 결함을 1개씩 반환했습니다. [Linux 실행 결과](live-checks-linux.json)

Claude에는 도구를 제공하지 않고 안전 모드로 실행합니다. Codex에는 읽기 전용 sandbox와 셸·웹·플러그인·앱·위임 비활성화를 적용합니다. 검토 입력은 요구사항·변경 코드·실제 테스트 근거이며 구현자의 자기평가를 포함하지 않습니다. 재귀 호출·API 라우팅·회차 3 이상을 거부하는 테스트가 통과했습니다.

Claude에는 공식 codex 플러그인을 설치했고 stop-review gate는 기본 false임을 소스로 확인했습니다. Codex에는 로컬 제한형 ai-review 플러그인을 설치했습니다. 비공식 cc-plugin-codex 원본은 권한 우회 때문에 비활성화했습니다. 최소 패치와 출처를 보관하되 패치만으로 전체 안전성을 보증하지 않습니다.

## Skills 및 MCP

공통 Skills 2개는 스킬 검증기를 통과했고 두 CLI의 검색 위치에 배포했습니다. Claude의 AGENTS 참조 읽기 결과는 Standard였습니다. OpenSpec은 격리 프로젝트에서 실제 초기화하여 Codex·Claude용 Skills 생성까지 확인했습니다. Superpowers는 선별 절차만 참조하며 전체 자동 워크플로를 활성화하지 않았습니다.

실제 도구 호출: 제한형 리뷰 MCP의 review_policy, Serena initial_instructions, Context Mode ctx_execute(42 반환), Context7 resolve-library-id(React 문서), Playwright browser_navigate, Chrome DevTools list_pages. 선택 MCP는 전역에 일괄 등록하지 않았습니다. 브라우저 테스트는 독립 프로필로 수행하고 종료했습니다.

## Hooks와 승인 정책

Windows와 WSL의 공식 `/hooks` 화면에서 작성한 PreToolUse 훅의 경로·명령을 확인하고 신뢰 등록했습니다. 화면상 Installed 1 / Active 1을 확인했습니다. 훅 스크립트의 실제 subprocess 차단 테스트와 Claude의 훅 이벤트는 확인했습니다.

**제한:** 이 Codex 실행 경로에서는 headless 셸 호출에 대한 사용자 command hook 실행을 관측하지 못했습니다. 따라서 Codex의 실제 셸 차단까지 통과했다고 표시하지 않습니다. 별도 설치로 0.171.0도 비교했지만 개선되지 않고 호환성 경고가 있어 채택하지 않았으며 해당 실험 패키지를 제거했습니다. 기존 0.146.0을 유지합니다.

공식 문서상 Codex PreToolUse의 `ask`는 현재 미지원이어서 사용하지 않습니다. 훅은 리뷰 자식의 변경 도구·권한 우회에 대한 deny만 제공합니다. 원격 Push와 위험한 Git 명령의 승인은 별도 네이티브 execpolicy prompt 규칙으로 구성하고 정책 검사기로 검증했습니다. 리뷰 안전성은 훅 실행에 의존하지 않습니다. [공식 Hooks 동작](https://learn.chatgpt.com/docs/hooks)

현재 채팅에 주입된 권한은 설정 파일 수정으로 소급 변경되지 않습니다. 새 개발 CLI는 Start-Codex의 작업 영역 쓰기·필요 시 승인 설정을 사용합니다. 기존 개별 프로젝트 및 업무 플러그인 설정은 보존합니다.

## 멀티 에이전트·Worktree

실제 Native 자식 에이전트 생성 메타데이터에서 ai_dev_reviewer, 깊이 1을 확인했습니다. 두 임시 Worktree의 서로 다른 변경이 메인 checkout에 영향을 주지 않는 통합 검사를 통과했습니다. 동시 자식 4개·깊이 1을 설정하고, 리뷰 프로세스도 부모의 동시 작업 예산에 포함하도록 공통 규칙에 명시했습니다. 리뷰 브리지 자체의 프로세스 슬롯은 4개입니다.

OMX는 WSL 실험용 소스를 준비했으며 Team·오케스트레이션을 기본 실행하지 않았습니다. ECC·gstack·Claude Mem·Beads·RTK는 중복과 추가 상태 관리 때문에 기본 설치에서 제외했습니다.

## 빌드·테스트 및 백업·복원

Windows·WSL 각각 안전성/회귀 테스트 16개가 통과했습니다. 도구·MCP·네이티브 승인 규칙·Worktree 통합 검사는 verification-results.json에 기록했습니다. Gitleaks의 저장소 소스 검사에서 비밀정보 탐지가 없었습니다. PowerShell/Bash 설치 스크립트 구문 검사와 프로젝트 초기화 재실행 보존 검사를 완료했습니다.

독립 검토로 발견한 부분 복원 실패의 구제 백업 결함을 수정하고 실패 주입 테스트를 추가했습니다. manifest 변조·해시 변조·후속 사용자 변경·경로 이탈·symlink·인증 파일 제외도 검사했습니다. 백업 payload와 manifest 인덱스는 Git 밖에 보관하며 Windows 사용자 ACL 및 Linux 700/600 권한을 사용합니다. 별도 manifest 인덱스는 우발적 손상 감지 장치이며 같은 권한의 공격자에 대한 암호학적 인증 장치는 아닙니다.

## 사용량 및 성능 비교

Codex·Claude의 로컬 사용량 JSON 조회를 확인했습니다. fork 기록 중복 집계 경고가 있어 정확한 청구액·잔여 구독 한도로 해석하지 않습니다. API 결제로 전환하지 않았습니다.

Node·Python·.NET 과제 각 1회씩 두 구성으로 총 6회 실행했으며 모두 통과했습니다. 원본 테스트 파일의 해시도 유지되었습니다.

| 지표 | 기준 구성 | 확장 구성 |
|---|---:|---:|
| 과제 성공 | 3/3 | 3/3 |
| 시간 중앙값 | 57.052초 | 56.338초 |
| 토큰 중앙값 | 84,987 | 94,597 |
| 사용자 개입 | 0 | 0 |

토큰은 캐시를 포함한 입력+출력 합계이며 실제 구독 비용이 아닙니다. 시간은 약 1.25% 감소하고 토큰은 약 11.31% 증가했습니다. 표본이 작고 캐시 영향이 있습니다. 두 구성 모두 기존 사용자 전역 AGENTS 지침을 유지했으므로 완전한 공장 초기화 상태의 비교는 아닙니다. [상세 결과와 한계](benchmark-results.json)

선택 MCP·교차 리뷰가 필요 없는 작은 과제에는 추가 기능을 실행하지 않았습니다. 이번 결과로 기본 확장을 확대하거나 반복 실험을 추가하지 않았습니다. 선택 프로필을 유지합니다. 초기 설치 점검 중 발생한 미지원 모델·백업 ACL 하위의 테스트 경로 문제는 수정하고 성공 비교와 분리해 기록했습니다.

## 미완료 및 의도적 비활성

- Codex headless 셸 경로의 command hook 실제 호출: 확인 실패. 네이티브 sandbox/execpolicy 및 도구 없는 리뷰로 보완하며 정상 호출로 과장하지 않습니다.
- 완전히 분리된 인증 홈의 순정 비교와 3회 반복 실험: 미실행. 현재 결과는 잠정 비교입니다.
- OMX Team, 기억 DB, hosted Context Mode, RTK 중첩 압축, 선택 MCP 상시 실행: 의도적 비활성입니다.
- 비공식 구성요소의 전체 하위 의존성 형식적 보안 감사: 수행하지 않았습니다. 검토 범위와 제한은 security-review.md에 기록했습니다.
