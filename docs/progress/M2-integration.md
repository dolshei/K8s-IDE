# M2-integration — App.vue·ResourcesView·i18n 통합

## 목표
M2-08(Config/Network/Storage/Access/Cluster 뷰)과 M2-10(네임스페이스 필터·검색·명령 팔레트)에서
소유 경로 밖으로 남겨둔 통합 작업을 완료한다.

## 소유 경로
- `apps/desktop/src/App.vue`
- `apps/desktop/src/views/ResourcesView.vue`
- `apps/desktop/src/i18n/en.ts`
- `apps/desktop/src/i18n/ko.ts`

## 작업 목록
- [x] en.ts / ko.ts — config, network, storage, access, cluster, nav 키 추가
- [x] App.vue — useCommandPaletteHotkey() 등록, CommandPalette·KeyboardHelp 마운트
- [x] ResourcesView.vue — NamespaceFilter·SearchBar 추가, useResourceFilter 연결
