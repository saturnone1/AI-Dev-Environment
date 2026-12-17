# 별도 CLI·WSL 전문가 구성 기록

> 사용자의 주 대상은 Codex Desktop입니다. 이 문서의 CLI 설치·프로필·OMX 검증은 Desktop 개선 결과와 구분합니다. 현재 기준은 [Desktop 적용 보고서](desktop-configuration.md)입니다. Desktop 사용에 별도 터미널이나 OMX 훅 신뢰는 필요하지 않습니다.

2026-12-04 사용자 요청에 따라 초기 최소 구성에서 전문가 구성으로 전환했습니다. 초기 installation-report.md와 benchmark-results.json은 전환 이전의 기록입니다.

## 실제 설치·활성 상태

| 구성 | 상태·역할 |
|---|---|
| Codex Native | Windows 기본 구현·통합 엔진. High/Standard 기본, Quick은 Medium |
| Oh My Codex 0.22.35 | Windows CLI 설치, Ubuntu CLI 및 프로젝트 setup 완료. WSL의 durable Team·Worktree 실행 엔진 |
| Superpowers 7.0.2 | 계획·TDD·디버깅·완료 검증·브레인스토밍·Worktree 절차 6개를 실제 설치. expert-workflows 1.1.0의 단일 lazy gateway에서 필요한 절차만 로딩 |
| OpenSpec 2.3.0 | 요구사항·변경 명세의 단일 기준 |
| Context Mode 2.2.7 | Codex 전역 MCP, Claude 플러그인 설치. 대량 출력 실행·검색·필요 부분만 반환 |
| Serena | 두 OS의 격리 venv. Codex 전역 심볼 탐색. `--project-from-cwd`로 해당 세션의 프로젝트를 찾음 |
| Context7 | Codex 전역 공개 문서 MCP. 유료 API 전환 없이 공개 라이브러리 질의 |
| RTK OSS 1.3.0 | Windows 설치·실행 검증. 개별 셸 출력 압축의 대안. 유료 proxy 및 자동 rewrite hook 미설치 |
| Claude 독립 리뷰 | 기존 제한형 ai-review 유지. reviewer child는 플러그인·MCP·쓰기·재귀 호출 차단 |
| 브라우저 MCP | 웹 작업 프로필에 준비. Context/semantic 역할과 무관한 작업에는 실행하지 않음 |

전문가 구성은 모든 컨트롤러를 동시에 실행하는 설정이 아닙니다. 기능은 실제 설치하되 호출·소유권을 나눕니다. 기존 업무용 플러그인은 제거하지 않았습니다. 개발 CLI의 expert.config.toml에서만 업무 플러그인과 앱 전용 MCP를 제외합니다.

## 충돌 방지

- 같은 작업 공간의 전문 CLI는 lock으로 하나의 컨트롤러만 시작합니다. Native/OMX 동시 실행 및 리뷰 자식 재호출을 거부합니다.
- OMX Team은 native delegation 비활성, 작업자 최대 4개, 각 작업자의 위임도 비활성으로 실행합니다. 작업자 모델은 실제 계정에서 검증한 gpt-5.6-sol로 고정합니다.
- 안전한 omx 진입점은 우회·계정 회전·미검증 Spark 옵션과 5개 이상 Team을 거부합니다. 원본 CLI 자체를 변조하지 않습니다.
- 같은 MCP transport 중복을 검사합니다. 프로젝트 profile 명령은 이미 등록된 전역 Context Mode/Serena/Context7 기능을 재사용합니다.
- Context Mode가 한 출력의 소유자이면 RTK를 중첩하지 않습니다. RTK 자동 rewrite hook은 설치하지 않았습니다.
- Superpowers의 자동 시작 loader·별도 병렬 dispatcher·별도 reviewer는 설치하지 않았습니다. OpenSpec은 명세, Superpowers는 절차, 선택한 Native/OMX는 실행, ai-cross-review는 독립 리뷰를 소유합니다.
- 업스트림 Context Mode/OMX setup의 자동 도구 승인·hook trust hash를 그대로 적용하지 않았습니다. OMX 프로젝트의 자동 신뢰 값을 제거하고 공식 신뢰 절차를 유지했습니다.
- OMX 원본의 긴 AGENTS 지침은 .omx/upstream-guidance.md에 보관하고 시작 시에는 짧은 연결 규칙만 로딩합니다.
- 계정 인증 홈은 기존 Linux ~/.codex를 명시적으로 사용합니다. Windows 토큰 복사, 토큰 추출, 타 플랫폼 OAuth 재사용 SDK는 사용하지 않습니다.

이 검사는 관리하는 구성의 충돌을 막습니다. 사용자 임의 설치나 원본 CLI를 직접 실행하는 모든 경우에 대한 무충돌 보증은 아닙니다.

## 토큰 최적화 측정

15,002행·1,083,952바이트의 고정 로그에서 오류 2개를 보존하며 Context Mode 출력은 108바이트였습니다. o200k_base 추정치는 209,016 → 34 토큰으로 약 99.984% 감소했습니다. 원문은 로컬 파일에 남습니다.

별도 테스트 출력은 RTK를 사용해 419 → 109바이트로 줄었습니다. 실패한 테스트가 성공으로 바뀌지 않고 오류 표식도 보존되는지 확인했습니다. 두 압축기를 같은 출력에 겹치지 않았습니다. [측정 데이터](expert-token-measurements.json)

이는 도구 출력·토크나이저 추정치이며 전체 작업의 실제 구독 사용량 절감률이 아닙니다. 시작 컨텍스트에는 새 도구·기능의 메타데이터 비용이 있으므로, 문서·프로시저는 lazy gateway로 필요한 부분만 읽습니다. 추론 수준을 전부 최고값으로 올리거나 단순 작업에 Team을 자동 실행하지 않습니다.

Quick CLI는 `expert-quick` 프로필에서 개발 MCP를 시작하지 않고 Medium으로 실행합니다. Standard 이상은 `expert` 프로필에서 관련 MCP를 제공합니다. 3,000토큰 출력 제한은 해당 프로필에만 적용하며 전역 출력 제한으로 강제하지 않습니다. 개발용 MCP를 전역에 등록한 것은 데스크톱에서도 사용할 수 있도록 요청 범위에 따라 의도적으로 적용한 구성입니다.

## 실행

Windows:

```powershell
cd $HOME/source/repos/AI-Dev-Environment
./scripts/windows/Start-Expert.ps1 -Project C:/path/to/project
./scripts/windows/Start-Expert.ps1 -Mode Quick -Project C:/path/to/project
./scripts/windows/Start-Expert.ps1 -Engine omx -Project /home/taewon/source/repos/AI-Dev-Environment
```

기존 Start-Codex.ps1도 이제 Expert 실행기로 연결됩니다. Codex 데스크톱은 새 채팅/재시작 후 새 MCP와 Skill 목록을 로딩합니다. 현재 진행 중인 대화에 도구가 소급 주입된다고 가정하지 않습니다.

WSL:

```bash
cd ~/source/repos/AI-Dev-Environment
omx --version
omx doctor
node scripts/shared/expert.mjs launch --engine omx --cwd "$PWD"
```

OMX doctor는 프로젝트 scope에서 19 passed / 2 warnings / 0 failed였습니다. 두 경고는 사용자 요구의 max_depth=1과 토큰 절감을 위한 AGENTS 지침 외부화에 대한 업스트림 소유권 검사입니다. 원본 계약과 완전히 동일하다고 표시하지 않았으며, 위임 차단은 실행 인자로 별도 적용합니다. OMX 원본 hook은 새 프로젝트에서 공식 신뢰 확인이 필요하고, 이전 보고서의 Codex headless hook 경로 제한도 남아 있습니다.

전역 설정·plugin 등록은 변경 전 백업했습니다. `ai-dev.mjs backups`와 `restore --id ID`로 확인·복원할 수 있습니다. 브라우저·개인 업무 플러그인·펫은 유지했습니다.

## 이번 검증 범위와 제한

Windows와 WSL 모두 자동 테스트 23/23 통과, Windows Gitleaks 검사에서 비밀정보 0개였습니다. Context Mode 직접 MCP 프로토콜 호출과 실제 로그 축소는 성공했습니다. 전문가 프로필의 Codex 모델 실행은 완료했지만, headless `approval_policy=never`에서 MCP 호출은 승인 정책으로 취소되었습니다. 이를 도구 통합 성공으로 집계하지 않았으며 자동 승인 설정을 추가하지 않았습니다. 인터랙티브 세션의 도구 승인 후 호출은 별도 확인이 필요합니다. OMX는 실제 Team 실행을 시도하여 작업자 전용 Worktree 생성을 확인했지만, `Worker worker-1 did not become ready`로 작업 완료 검증은 실패했습니다. 시작 검증에서 발견한 짧은 모델 인자 해석과 누락된 네이티브 런타임은 수정했습니다. 현재 실패 원인은 확정하지 않았으며 대화형 시작 화면 확인이 필요합니다. 검증용 tmux 세션은 모두 종료했고 진단 자료는 Git 제외 .local에 보존했습니다.

## 호환성 패치와 재설치

Context Mode 2.2.7은 Gemini용 `hooks/hooks.json`과 Claude 전용 `hooks/claude-code.json`을 함께 배포하여 Claude 2.1.237이 기본 경로를 자동 탐색할 때 잘못된 이벤트를 거부했습니다. `context-compat.mjs`는 버전·이벤트·명령을 확인하고 사용자 백업을 만든 뒤 Gemini 기본 파일만 `.disabled`로 보존합니다. Claude 전용 훅과 승인 정책은 유지합니다. 두 OS 모두 공식 Codex, Context Mode, expert-workflows 플러그인 3개가 오류 없이 로딩됩니다. Windows에서는 실제 SessionStart 훅 직접 실행도 exit 0으로 확인했습니다.

OMX 명령 진입점은 진단·상태·Team·안전 실행 경로를 제공합니다. raw setup, 별도 exec/ralph/autopilot 런처와 OAuth 통합은 공개 안전 진입점에서 제외했습니다. 관련 개발 절차는 선택한 세션에서 필요할 때 사용하며, 다른 컨트롤러를 별도로 시작하지 않습니다. Team은 Expert OMX 세션에서만 시작할 수 있습니다. 원본 CLI는 보존하지만 원본 경로 직접 실행은 보호 범위 밖입니다.

준비된 core 위에 Windows는 `scripts/windows/Install-Expert.ps1 -Apply`, Linux는 `bash scripts/wsl/install-expert.sh --apply`를 사용합니다. 사전 조건은 고정된 Superpowers 소스와 해당 OS의 Serena venv입니다. 일반 설치기로 각각 `provision.mjs vendor obra/superpowers`, `provision.mjs vendor oraios/serena` 후 Serena는 `uv sync --project .tools/upstream/serena --no-dev`로 준비합니다. Linux 스크립트는 구문 검증했으며 변경 후 전체 재설치는 실행하지 않았습니다.

## OMX 실행 검증에서 추가로 확인한 내용

OMX 0.22.35의 작업자 인자 파서는 `-m`을 모델 선택으로 소비하지 않아 기본 모델을 추가했습니다. 두 진입점에서 공유하는 `--model gpt-5.6-sol` 상수로 고쳤고, 실제 설치된 파서를 사용하는 회귀 테스트에서 모델 1개·on-request 승인·workspace-write sandbox를 확인했습니다. npm lifecycle을 기본 차단했으므로 필요한 omx-runtime은 별도 검토한 공식 checksum 검증 함수만 실행해 설치했습니다. 전체 postinstall이나 승인 우회는 실행하지 않았습니다.

Linux runtime 0.22.35 SHA-256: `3c924f0f1864fd2cc7ea089866214d22503cb8babc876e7c6f53d077b82c5ec5`. `scripts/shared/omx-runtime.mjs`와 Linux 전문가 설치기에 이 검증을 반영했습니다. OMX의 기본 task delegation 문구는 native probe를 요구할 수 있지만 실제 native 위임 기능은 작업자 실행 인자로 비활성화합니다. 따라서 depth=1 정책으로 probe를 생략하고 필요한 경우 `Subagent skip reason:`을 보고해야 합니다.

## 대화형 확인과 CLI 업데이트

사용자가 Ubuntu 대화형 시작에서 Standard 스킬 로딩을 확인했습니다. 기존 보호 PreToolUse 훅 1개는 Active이고, OMX 이벤트 9개는 공식 Hooks 화면에서 사용자 신뢰 검토를 기다립니다. 9개 모두 동일한 `dist/scripts/codex-native-hook.js`를 실행하며 설치 원본 SHA-256 `07ae89b430321e63e36f3d8aa93f3cbecba445af83f16726a06b93b034252c97`과 일치합니다. 신뢰 해시는 자동 입력하지 않았습니다. 무인 작업자 준비 실패와 이 확인 화면의 관련성은 가능성이 높지만 아직 확정하지 않았습니다. OMX 시작 경로는 Team에 필요한 `--tmux`로 수정했습니다.

Ubuntu Codex는 공식 npm 0.174.0을 별도 prefix에 설치하고 구독 로그인 상태·실제 gpt-5.6-sol 응답(CLI_0174_READY)을 검증한 후 관리 symlink만 전환했습니다. 이전 0.146.0과 인증은 보존했습니다. Ubuntu bubblewrap 0.9.0-1ubuntu0.3도 설치했습니다. Windows 앱 CLI는 0.146.0을 유지합니다. 업데이트 재현은 `bash scripts/wsl/upgrade-codex.sh --apply`, 실행 경로 복원은 `python3 scripts/wsl/activate-codex.py --restore`입니다.

Windows의 기본 wsl 배포판은 Rancher이므로 개발 명령에는 반드시 `wsl -d Ubuntu-24.04 -u taewon`을 명시합니다. Rancher 기본 설정은 변경하지 않았습니다.
