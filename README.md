# 🐿️ WASD : 솔이의 산책 일기 (Co-op Arcade)

**2~4명의 플레이어가 방향키 `W · A · S · D`를 랜덤으로 나눠 맡아**, 한 번 출발하면 멈출 수 없는 다람쥐 **솔이**를 협동 조종하여 장애물과 길 경계를 피해 코인을 모두 모으고 골인하는 2D 협동 아케이드 게임입니다.

## ✨ 주요 특징
- **랜덤 WASD 키 추첨 & 재추첨 규칙**: 2인(각 2키), 3인(1~2키), 4인(각 1키) 자동 배정 + 룰렛 추첨 + 고정/스테이지마다/사망마다 재추첨 모드 지원
- **8방향 연속 이동 + 대각선 입력 유예**: 출발 이후 정지 불가! 두 플레이어가 동시에 키를 누르면 대각선으로 이동하며, 대각선에서 손을 뗄 때 미세한 타이밍 차이를 보정해 부드러운 대각선 직진을 지원
- **대형 스크롤 길(Path) 맵 25개 (`58×34` ~ `74×46`)**:
  1. 🌿 **에메랄드 숲** (1-1 ~ 1-5)
  2. 🏜️ **황금 사막 유적** (2-1 ~ 2-5)
  3. ❄️ **수정 얼음 동굴** (3-1 ~ 3-5)
  4. 🌋 **마그마 화산 요새** (4-1 ~ 4-5)
  5. 🌌 **별빛 우주 정거장** (5-1 ~ 5-5)
- **힐링 공책 낙서 UI & PC 와이드 화면 최적화**: 모눈종이 공책 감성, 부드러운 오르골 사운드, 스크롤 없는 PC 1화면 와이드 레이아웃 + 실시간 포스트잇 미니맵
- **초대 코드 온라인 멀티플레이어 (PeerJS WebRTC)** + **로컬 한 키보드 협동 (1~4인)**

## 🚀 로컬 실행 방법
```bash
npm install
npm run dev
```

## ☁️ GitHub → Cloudflare Workers 배포 방법
1. 이 저장소(`lemonpie601/WASD`)를 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Workers** → **Import a repository (GitHub 연결)**로 연결합니다.
2. 빌드 및 배포 설정을 아래처럼 입력합니다 (`wrangler.jsonc`가 포함되어 있어 정적 에셋과 SPA 라우팅이 자동 적용됩니다):
   - **Production branch**: `main`
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
3. **Save and Deploy**를 누르면 Cloudflare Workers로 배포 완료!

로컬에서 직접 배포하려면:
```bash
npm run deploy
```
