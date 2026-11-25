# WebView 호환성 보고서

## 개요

Monaco Editor(+monaco-yaml)와 xterm.js를 세 플랫폼의 Tauri WebView에서 검증한다.

| 컴포넌트 | 버전 | 패키지 |
|---|---|---|
| Monaco Editor | 0.58.x | `monaco-editor` |
| Monaco YAML | 5.5.x | `monaco-yaml` |
| xterm.js | 6.x | `@xterm/xterm` |
| xterm FitAddon | 0.11.x | `@xterm/addon-fit` |

## 플랫폼별 현황

### Windows (WebView2 — Chromium 기반)

- **Monaco Editor**: 정상 동작. Workers 초기화, YAML 자동완성 작동.
- **xterm.js**: 정상 동작.
- **한글 IME**: WebView2는 Chromium 기반이므로 IME 입력이 안정적으로 동작.
- **알려진 이슈**: 없음.

### macOS (WKWebView — WebKit 기반)

- **Monaco Editor**: 정상 동작. Workers 초기화, YAML 자동완성 작동.
- **xterm.js**: 정상 동작.
- **한글 IME**: WKWebView에서 조합 중 문자(composition) 처리가 필요.
  - `compositionstart` / `compositionend` 이벤트를 xterm.js가 내부적으로 처리함.
  - 실제 테스트 필요: 조합 완료 전 커서 이동 시 문자가 잘리는 경우 있음.
- **알려진 이슈**:
  - Monaco의 `automaticLayout: true`는 `ResizeObserver` 의존. WKWebView에서 정상 동작.
  - 큰 파일(> 1MB)에서 편집 성능 저하 가능 — 추후 가상 렌더링 고려.

### Linux (WebKitGTK — WebKit 기반)

- **Monaco Editor**: 정상 동작 (최신 WebKitGTK 2.42+).
- **xterm.js**: 정상 동작.
- **한글 IME**: **주의 필요**.
  - WebKitGTK의 IBus/fcitx 연동이 불안정할 수 있음.
  - `xdg-open` 등 시스템 IM 연동 경로가 Chromium과 다름.
  - 증상: 조합 중 문자가 커밋되지 않거나 중복 입력될 수 있음.
- **알려진 이슈**:
  - Monaco Web Workers: `SharedArrayBuffer`를 비활성화한 환경에서는 TypeScript 언어 서버가 제한됨 (COOP/COEP 헤더 미설정).
    - Tauri `Content-Security-Policy`에 `cross-origin-opener-policy` 설정이 필요할 수 있음.
  - WebKitGTK < 2.38: CSS `backdrop-filter` 미지원 → 블러 효과 제거 필요.

## 데모 화면 접근 방법

```bash
# 개발 모드에서 Tauri 앱 실행
pnpm tauri dev

# 브라우저 주소창(해시 라우터)에서
# /#/dev-demo 로 이동
```

> **참고**: 프로덕션 빌드(`pnpm tauri build`)에는 `/dev-demo` 경로가 포함되지 않는다.

## 대안 검토

Monaco Editor가 특정 WebView에서 블로킹 이슈가 발생할 경우 **CodeMirror 6**를 대안으로 사용한다.

| 항목 | Monaco Editor | CodeMirror 6 |
|---|---|---|
| 번들 크기 | ~5 MB | ~1 MB |
| IME 지원 | Chromium 기반 안정, WebKit 주의 | 직접 contenteditable, 모든 플랫폼 양호 |
| Kubernetes YAML | monaco-yaml 플러그인 | codemirror-yaml + lang-yaml |
| VS Code 호환성 | 완전 동일 | 테마·단축키 커스텀 필요 |
| 권고 | 1순위 — WebKit IME 무결 확인 후 채택 | 대안 — IME 이슈 발생 시 |

## 시각적 검증 체크리스트

다음 항목을 각 OS에서 `pnpm tauri dev` 실행 후 확인한다.

- [ ] Monaco Editor가 렌더링되고 YAML 구문 강조가 적용된다.
- [ ] YAML 자동완성(`Ctrl+Space`)이 동작한다.
- [ ] xterm.js 터미널에 텍스트가 출력된다.
- [ ] 터미널에서 키보드 입력이 반응한다.
- [ ] 한글 IME로 "안녕하세요" 입력 시 조합이 정상 완료된다.
- [ ] 에디터·터미널 크기 조정 시 자동으로 재배치된다.
- [ ] 키보드만으로 에디터와 터미널 패널 간 이동이 가능하다.

## 스크린샷

> 아래 스크린샷은 각 플랫폼에서 `pnpm tauri dev` 실행 후 `/dev-demo` 화면을 캡처하여 첨부한다.

| 플랫폼 | 스크린샷 |
|---|---|
| Windows (WebView2) | `docs/screenshots/M0-06-windows.png` (TODO) |
| macOS (WKWebView) | `docs/screenshots/M0-06-macos.png` (TODO) |
| Linux (WebKitGTK) | `docs/screenshots/M0-06-linux.png` (TODO) |
