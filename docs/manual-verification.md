# 수동 검증 체크리스트 — M1 클러스터 관리 MVP

kind 클러스터가 준비된 로컬 환경에서 아래 항목을 순서대로 확인합니다.

## 준비

```bash
# kind 클러스터 생성
kind create cluster --name kide-test

# kubeconfig 경로 확인
kubectl config view --minify --flatten > /tmp/kide-test.yaml
kubectl config get-contexts
```

## 1. kubeconfig 가져오기

- [ ] 앱을 실행한다 (`pnpm dev` 또는 빌드본 실행)
- [ ] Clusters 화면으로 이동
- [ ] "+ Add Cluster" 클릭 → kubeconfig 경로 입력 (`~/.kube/config` 또는 `/tmp/kide-test.yaml`)
- [ ] Import 클릭 후 클러스터 카드가 목록에 나타나는지 확인
- [ ] 카드에 서버 URL과 컨텍스트 이름이 올바르게 표시되는지 확인

## 2. 클러스터 연결

- [ ] 클러스터 카드의 "Connect" 버튼 클릭
- [ ] 상태 배지가 "Connecting"으로 즉시 바뀌는지 확인
- [ ] 수 초 내 상태 배지가 "Connected"로 바뀌고 Kubernetes 버전(예: `v1.31.0`)이 표시되는지 확인
- [ ] 연결된 클러스터 카드에 왼쪽 색상 바가 활성화되는지 확인

## 3. 화면 전환 중 상태 유지

- [ ] 클러스터 연결 중(Connecting) Settings 화면으로 이동했다가 돌아올 때 Connected 상태가 유지되는지 확인
- [ ] 연결된 상태에서 Settings 화면으로 이동했다 돌아와도 Connected 상태가 유지되는지 확인

## 4. 오류 처리

- [ ] kind 클러스터를 중지한다: `docker stop kide-test-control-plane`
- [ ] 약 30초 후 상태 배지가 "Error"로 바뀌는지 확인 (헬스 체크 주기: 30초)
- [ ] 오류 메시지가 클러스터 카드에 표시되는지 확인

## 5. 연결 해제

- [ ] "Disconnect" 버튼 클릭 → 상태 배지가 "Disconnected"로 바뀌는지 확인

## 6. 클러스터 제거

- [ ] 클러스터를 제거하면 목록에서 사라지고 연결도 종료되는지 확인
- [ ] 앱을 재시작해도 제거된 클러스터가 다시 나타나지 않는지 확인

## 7. 메타데이터 수정

- [ ] 클러스터 색상 변경이 카드에 즉시 반영되는지 확인 (UI 구현 후 확인)
- [ ] 즐겨찾기 토글이 재시작 후에도 유지되는지 확인 (UI 구현 후 확인)

## 환경 정리

```bash
kind delete cluster --name kide-test
```
