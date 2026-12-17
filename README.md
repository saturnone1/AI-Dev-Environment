# Personal AI Development Environment

**Codex Desktop을 기본 개발 화면**으로 사용하고 Claude Code를 내부의 독립 검토자로 연결하는 개인 개발 환경입니다. 사용자는 Desktop 채팅에서 작업을 지시합니다. 별도 CLI·WSL·OMX 터미널은 선택 실행 환경이며 Desktop 사용의 선행 조건이 아닙니다. 유료 API 자동 전환은 하지 않습니다.

현재 Desktop 전문 구성은 공통 작업 모드, Superpowers 절차 6개, Claude 독립 리뷰, 필요한 도구·문서만 읽는 흐름을 중심으로 합니다. Context Mode·Serena·Context7은 공통 MCP에 등록되어 있습니다. RTK와 WSL OMX는 별도 보조 환경이며 Desktop 기본 컨트롤러를 대체하지 않습니다. 현재 적용 상태와 한계는 [Desktop 보고서](docs/desktop-configuration.md), 과거 CLI 설치 기록은 [CLI 전문가 구성](docs/expert-configuration.md)을 참조하세요.

## Desktop에서 시작

평소처럼 프로젝트를 열고 채팅으로 요청하면 됩니다.

```text
이 프로젝트의 요구사항을 정리하고 기능을 구현해줘.
이번 변경을 Claude로 독립 검토해줘.
Quick 모드로 작은 버그를 수정해줘.
Deep 모드로 설계와 테스트 근거까지 검토해줘.
```

공통 스킬이 절차·도구·검토를 선택합니다. Desktop 재시작 후 현재 채팅에서 Claude 리뷰 시작·완료 조회, Serena 심볼 탐색, Context Mode 대량 출력 축소, Context7 공개 문서 조회를 실제 호출해 확인했습니다. CLI 프로필의 모델·출력 제한·업무 앱 제외 설정을 Desktop 적용 결과로 계산하지 않습니다. [Desktop 적용 보고서](docs/desktop-configuration.md)

## 별도 CLI 실행이 필요한 경우

Windows PowerShell에서:

```powershell
cd $HOME/source/repos/AI-Dev-Environment
. ./scripts/windows/Enter-Environment.ps1
node scripts/shared/ai-dev.mjs diagnose
./scripts/windows/Start-Codex.ps1 -Project C:/path/to/project
# OMX Team 실행은 별도 Linux checkout에서:
./scripts/windows/Start-Expert.ps1 -Engine omx -Project /home/taewon/source/repos/AI-Dev-Environment
```

기본 모드는 Standard, 추론은 High입니다. 현재 계정의 CLI에서 확인된 모델은 `gpt-5.6-sol`입니다. 기존 `gpt-6.1-sol` 설정은 CLI에서 지원되지 않아 백업 후 변경했습니다. 모델은 앱/계정/CLI마다 가용성을 다시 확인해야 합니다.

## 설치와 복원

```powershell
./scripts/windows/Install.ps1                 # 변경 미리보기
./scripts/windows/Install.ps1 -Apply          # core 설치·백업·설정 적용
./scripts/windows/Install.ps1 -Profile web -Apply  # 설치만, 자동 활성화 없음
./scripts/windows/Install-Expert.ps1 -Apply       # 준비된 core 위에 전문가 구성 적용
node scripts/shared/ai-dev.mjs backups
node scripts/shared/ai-dev.mjs restore --id BACKUP_ID
node scripts/shared/ai-dev.mjs restore --id BACKUP_ID --apply
```

설정 백업은 `%LOCALAPPDATA%/AI-Dev-Environment/backups`에 사용자 전용 ACL로 보관합니다. 인증 토큰과 세션은 백업하지 않습니다. 복원 후 사용자 변경이 감지되면 충돌로 중단합니다. 복원 직전에도 구제용 백업을 만듭니다. 최초 변경 이전 백업과 후속 변경별 백업이 있으며, 전체 변경을 되돌릴 때는 최신 변경부터 역순으로 복원합니다.

백업 manifest 해시는 별도 `manifest-index`에 보관해 우발적인 목록·대상 경로 변경도 감지합니다. 이 인덱스는 같은 사용자 권한의 공격자에 대한 암호학적 인증 경계가 아닙니다. 이전 형식 백업은 내용을 점검한 후 `index-backup --id ID --home EXPECTED_HOME`으로 등록할 수 있습니다. 이번 설치 과정의 기존 백업은 등록을 마쳤습니다. 복원 중간 실패 시에도 구제용 백업이 부분 적용 전·후 상태를 모두 인정하도록 테스트했습니다.

기존 Node/Git/Python 및 공식 Codex·Claude 설치를 재사용합니다. 설치 스크립트는 기존 공식 CLI가 없으면 설치 안내를 출력하며, 전역 npm 레지스트리나 기존 업무 플러그인을 초기화하지 않습니다. 모든 npm 설치는 이 환경에 한해 공식 레지스트리를 지정하고 lifecycle scripts를 기본 실행하지 않습니다. 바이너리는 공식 checksum을 검증합니다.

## 작업 모드

| 모드 | 사용 기준 | 기본 동작 |
|---|---|---|
| Quick | 명확하고 작은 저위험 수정 | Codex 단독, 관련 검증, Medium |
| Standard | 일반 기능·버그 수정 | High, 필요한 명세와 테스트, 선택적 독립 검토 |
| Deep | 보안·인증·아키텍처·넓은 영향 | 변경 명세, 설계, 독립 검토 |
| Autonomous | 명확한 목표·완료 조건이 있는 장기 작업 | 체크포인트, 최초 60분/10작업 한도 |

모드는 권한을 확대하지 않습니다. Native Agents는 서브에이전트 최대 4개·깊이 1이며 호스트의 더 낮은 제한을 따릅니다. 병렬 구현은 별도 Worktree에서 진행합니다. OMX Team과 Native 오케스트레이션은 동시에 실행하지 않습니다.

## 독립 교차 리뷰

원래 요구사항과 실제 테스트 결과를 별도 UTF-8 파일로 준비합니다. 구현자의 자기평가를 섞지 않습니다.

```powershell
node scripts/shared/ai-dev.mjs review --reviewer claude --cwd C:/path/to/project --base HEAD --requirements C:/path/requirements.md --tests C:/path/test-results.md --dry-run
node scripts/shared/ai-dev.mjs review --reviewer claude --cwd C:/path/to/project --base HEAD --requirements C:/path/requirements.md --tests C:/path/test-results.md
```

반대 방향은 `--reviewer codex`입니다. Claude에는 도구를 제공하지 않고, Codex에는 읽기 전용 sandbox와 제한된 기능을 적용합니다. 전체 변경 코드·diff·테스트 근거를 패킷으로 제공합니다. 따라서 검토자가 임의로 추가 파일을 읽거나 테스트를 실행하지 않으며 부족한 문맥은 limitations로 반환합니다. 최대 900KB이므로 큰 변경은 나눠 검토합니다. 비밀 파일·바이너리 변경은 거부합니다.

`--round 1`, `--round 2`로 자동 재검토 회차를 명시합니다. 3회 이상 및 자식 리뷰의 재호출은 거부합니다. 기본 10분 제한이며 취소 시 하위 프로세스를 정리합니다. 자동 수정은 구현 부모만 수행합니다.

Claude Code에는 OpenAI 공식 `codex@openai-codex`가 설치되어 있습니다. 자동 stop-review gate는 기본 false입니다. Codex에는 로컬 제한형 `ai-review@ai-dev-environment`가 설치되어 있습니다. 업스트림 비공식 연결은 권한 우회가 발견되어 원본을 활성화하지 않았습니다. 비교용 최소 패치는 `manifests/cc-plugin-no-bypass.patch`에 보관합니다.

## 선택 MCP

```powershell
node scripts/shared/profile.mjs --profile semantic --cwd C:/path/to/project
node scripts/shared/profile.mjs --profile semantic --cwd C:/path/to/project --apply
node scripts/shared/profile.mjs --profile off --cwd C:/path/to/project --apply
```

| 프로필 | 역할 |
|---|---|
| semantic | Serena 심볼·참조 탐색. GUI/dashboard 비활성 |
| context | 로컬 Context Mode의 출력 실행·인덱스 검색 |
| docs | Context7 외부 공개 문서 조회. 비공개 코드 전송 금지 |
| web | 독립 Chrome의 Playwright 자동화 |
| web-debug | 독립 Chrome DevTools 분석. 사용 통계·CrUX·업데이트 확인 비활성 |
| off | 이 도구가 관리하는 프로젝트 MCP만 제거 |

프로필 렌더러는 `.codex/config.toml`과 `.mcp.json`을 백업 후 병합합니다. 프로젝트 신뢰와 도구 승인은 여전히 필요합니다. 전문가 구성에 이미 등록된 전역 MCP는 재사용합니다. RTK는 Context Mode와 중첩하지 않고 개별 명령의 대안으로 사용합니다.

Context Mode는 전역 setup을 실행하지 않았으므로 `doctor`가 미설정으로 보고하는 것이 정상입니다. 선택 MCP의 실제 도구 호출은 확인했습니다. Serena는 lockfile 기반 격리 venv에 설치되어 있습니다. 현재 초기화 도구 수가 적고 실제 기능은 `serena_repl`을 통해 지연 로딩됩니다.

## 새 프로젝트와 공유 지식

```powershell
node scripts/shared/ai-dev.mjs init-project --cwd C:/path/new-project
node scripts/shared/ai-dev.mjs init-project --cwd C:/path/new-project --apply
node scripts/shared/tool.mjs openspec init --help
```

기존 파일은 보존합니다. AGENTS.md가 공통 규칙이고 CLAUDE.md는 이를 참조합니다. 확정 아키텍처·기술 결정·체크포인트는 docs Markdown에, 변경 요구사항은 OpenSpec에 기록합니다. Superpowers의 선별 절차는 [개발 절차](docs/workflows.md)에 연결되어 있으며 자동 분산 실행은 기본 적용하지 않습니다.

## WSL

Ubuntu는 Windows와 별도 인증·설정·checkout을 사용합니다. Linux 저장소 위치는 `~/source/repos/AI-Dev-Environment`입니다.

```bash
# 새 Ubuntu에 최초 설치할 때만 root로 bootstrap 실행
bash scripts/wsl/bootstrap.sh taewon
# 일반 개발 사용자로 실행
python3 scripts/wsl/install-runtime.py
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
bash scripts/wsl/install.sh --apply
codex login
claude auth login --claudeai
node scripts/shared/ai-dev.mjs diagnose
```

bootstrap은 시스템 패키지만 설치하고 sudo 무승인 설정을 만들지 않습니다. `.NET 10`은 `install-dotnet.py`로 공식 SHA512 검증 후 사용자 디렉터리에 설치합니다. Windows 인증 파일과 node_modules는 복사하지 않습니다. 동일 checkout을 Windows·WSL 양쪽에서 수정하지 않습니다. OMX는 WSL 실험용 소스만 제공하며 정상 기본 구성에서는 실행하지 않습니다.

## 검증과 사용량

```powershell
npm test
npm run verify
node scripts/shared/tool.mjs ccusage codex daily --offline --no-cost
node scripts/shared/tool.mjs ccusage claude daily --offline --no-cost
node scripts/shared/benchmark.mjs                # 6회 계획 미리보기
node scripts/shared/benchmark.mjs --apply        # 실제 구독 사용
```

사용량은 로컬 기록 기반이며 누락·중복 fork 기록 경고가 있을 수 있습니다. 구독 요금이나 남은 한도를 정확히 환산하지 않습니다. 원본 사용량·세션 기록은 Git에 포함하지 않습니다.

Codex의 새 Hooks는 `/hooks`에서 `ai-dev-policy.mjs`를 검토하고 신뢰해야 클라이언트가 실행합니다. 신뢰 파일을 직접 조작하거나 우회 옵션을 사용하지 않습니다. Hook은 보조 방어이며 sandbox·리뷰 도구 제한이 기본 경계입니다.

검증 결과는 [설치 보고서](docs/installation-report.md), [검증 JSON](docs/verification-results.json), [성능 비교](docs/benchmark-results.json), [출처 목록](manifests/sources.lock.json)을 참고하세요.
