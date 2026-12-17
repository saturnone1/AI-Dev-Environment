# 보안 검토 및 도입 판정

2026-12-04 기준의 설치 가이드·manifest·핵심 실행 경로 검토입니다. 전체 의존성에 대한 형식적 보안 감사나 안전 보증은 아닙니다. 고정 커밋과 npm integrity는 manifests에 기록합니다.

| 대상 | 검토 결과와 제한 |
|---|---|
| 공식 Codex·Claude CLI | 공식 구독 인증. API 라우팅 환경변수 감지 시 리뷰 중단. 인증 파일을 읽어 토큰을 추출하지 않음 |
| openai/codex-plugin-cc | thread 기본값이 read-only/never이고 stopReviewGate 기본값 false임을 소스에서 확인. rescue/transfer는 리뷰 워크플로에 사용하지 않음 |
| lzhgus/cc-plugin-codex | ping과 buildArgs에 권한 우회 발견. 기본 true 제거·우회 인자 거부 패치 보관. 패치만으로 전체 읽기 전용성이 증명되지는 않아 업스트림 플러그인은 비활성. 제한형 로컬 브리지 사용 |
| 로컬 리뷰 MCP | stdio 전용. model tools 없는 Claude와 제한된 Codex에 패킷 전달. 자식 재호출·유료 API fallback 거부. 별도 상시 서버 없음 |
| Serena | 고정 커밋·uv.lock 기반 설치. 언어 서버·네트워크 다운로드·로컬 파일 접근 기능이 있으므로 프로젝트 범위에서만 활성화. dashboard·GUI 자동 실행 비활성 |
| Context Mode | 로컬 MCP만 설치·검증. hosted Gateway 미도입. 전역 hook/setup 미적용. 내장 실행 기능을 OS 보안 sandbox로 간주하지 않음 |
| Context7 | 외부 공개 문서 서비스에 공개 라이브러리 질의만 전송. 무료 접근 실패 시 중단/공식 문서 조회, 유료 전환 없음 |
| 브라우저 MCP | 개인 Chrome 세션에 자동 연결하지 않고 isolated 프로필 사용. DevTools 통계·CrUX·업데이트 확인 비활성 |
| Superpowers | 필요한 planning/debugging/verification 문서만 선별 참조. 전체 자동 지시·agent workflow·visual companion 서버 미활성 |
| OMX | Windows 기본 환경에 설치·실행하지 않음. WSL lab 소스만. OAuth 재사용 SDK·외부 플랫폼 연결 미도입 |
| ECC·gstack·Claude Mem·Beads·RTK | 기본 설치 제외. 절차·기억·명세·출력 처리 중복. 장기 보존·background·추가 전송·과금 기능은 도입하지 않음 |
| npm 패키지 | 정확한 버전 및 lockfile. ignore-scripts로 설치. ast-grep/lefthook은 배포된 native optional dependency 사용 |
| uv·ripgrep·Gitleaks | 공식 릴리스와 공식 checksum 파일에서 해시를 고정하고 다운로드 검증. 검증 후 압축 해제·실행 |

검토 도구에 들어가는 소스와 테스트 근거는 해당 OpenAI/Anthropic 구독 서비스로 전송됩니다. 민감 프로젝트는 조직 정책을 확인한 뒤 사용해야 합니다. 이 환경은 프록시 우회, OAuth 토큰 추출 또는 인증 재배포 기능을 제공하지 않습니다.

Gitleaks 최초 전체 디렉터리 검사에서 업스트림 예제·제3자 타입 선언의 9개 탐지가 나왔습니다. 해당 경로는 `.tools` 안에 있고 Git에서 제외되어 있습니다. 소스 검사 설정은 `.tools`·`.local`·node_modules를 제외하며, 실제 저장소 소스 검사에서 탐지가 없는지 별도로 확인합니다. 비밀 문자열 자체를 보고서에 기록하지 않습니다.
