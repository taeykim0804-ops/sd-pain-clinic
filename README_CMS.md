# 서울SD 홈페이지 관리센터 (SD-001 / SD-002 / SD-003)

## 변경 내용
- 기존 index.html의 자동 팝업 2개를 접힘형 공지 카드로 변경. 기존 포스터와 진료·가격·지도·네이버 블로그 파일 유지.
- /admin: 공지 작성, 사진 업로드(자동 JPEG 최적화), 게시 시작/종료, 순서·노출 설정, 요일별 진료/물리치료/휴게시간, 날짜별 특수 일정, 승인된 화면 미리보기.
- 임시 저장과 환자에게 공개되는 데이터 분리. 이전 승인본 최근 3건 복원 가능.
- 공개 API는 승인된 데이터 중 한국시간 기준 현재 게시 중인 공지 및 진료시간만 반환. 30초 CDN 캐시, 열린 화면은 약 1분마다 갱신.
- 관리자 API: 원장 비밀번호, 서버 저장 세션(2시간), Secure/HttpOnly/SameSite=Strict 쿠키, 요청 출처 검사, 로그인 요청 제한, 서버 입력 검증, 버전 충돌 차단. 인증·저장 설정 없이는 관리자 잠금. 단일 원장 계정이며 직원별 역할 및 2단계 인증은 추가 과제.
- Redis 미설정 시 기존 공지·기본 진료시간 유지. 설정된 저장소 장애 시 환자 화면에 확인 안내하고 오래된 공지 대신 문의 메시지 표시.
- 저장은 GitHub 코드 수정이 아니라 Redis 데이터에 저장. 소스에는 비밀번호나 API 키를 포함하지 않음.

## Vercel 설정 후 활성화 (필수)
현재 기존 Vercel 프로젝트의 /api/naver-blog.js 방식(CommonJS Node.js Functions)을 활용합니다. 추가 npm 패키지는 없습니다.
1. Vercel 프로젝트 sd-pain-clinic에서 Marketplace > Upstash Redis(또는 Upstash Redis REST 호환 저장소)를 연결합니다. 요금·한도 및 이용 조건 확인 후 선택합니다. 운영과 Preview의 저장소는 분리 권장. 함수는 배포 환경별 키를 분리합니다.
2. 환경 변수 UPSTASH_REDIS_REST_URL 및 UPSTASH_REDIS_REST_TOKEN(또는 KV_REST_API_URL 및 KV_REST_API_TOKEN)을 프로젝트 환경에 연결합니다.
3. Settings > Environment Variables에서 SD_ADMIN_PASSWORD를 추가합니다. 최소 16자 이상의 고유한 무작위 비밀번호(서로 다른 환경은 다른 값)를 Secret으로 직접 입력합니다. GitHub 공개 저장소나 메시지에 토큰·비밀번호를 넣지 마십시오.
4. 해당 환경에서 재배포. 기존 배포에는 신규 환경 변수가 즉시 적용되지 않는 경우가 있으므로 반드시 배포 상태를 확인합니다.
5. /admin에서 로그인. 환자 개인정보 및 진료 기록은 입력하지 마십시오. 먼저 Preview 환경에서 임시 저장·공지 게시/종료·특별 일정·승인·이전본 복원·이미지 업로드를 시험하고, 확인 후에 운영에 적용합니다.

공식 자료:
- https://vercel.com/docs/environment-variables
- https://upstash.com/docs/redis/howto/vercelintegration
- https://upstash.com/docs/redis/features/restapi

## 제한 및 운영 체크
- 포스터는 JPG/PNG/WebP 입력(10MB 이하), 1200px 이하 JPEG로 최적화. 공지 최대 12건, 예외 일정 최대 60건, 현재 콘텐츠 약 600KB 한도. 원본 포스터 경로는 유지.
- 진료시간 수정 시 토요일 물리치료 시간은 원본에 별도 명시되지 않아 미설정 기본값. 실제 진료 정책 확인 필요. 네이버/구글 외부 진료정보는 자동 변경되지 않음.
- 초기 공지 문구 및 포스터의 실제 진료·의료광고 내용은 원장 확인 후 게시.
- 정규시간이 아니라 날짜별 예외 시간을 우선 적용. 시작 시각 포함, 종료 시각 제외. 시간대는 Asia/Seoul.
- 관리자 로그인이 만료되면 다시 로그인. 승인 이전 편집 내용은 저장 버튼으로 서버에 보존.
- 환경 변수나 외부 저장소가 준비되기 전에는 운영 관리자 화면을 사용하지 못함. 관리자 보안/실제 스토리지 통합 QA 및 복원 시험 후 운영 전환할 것.

## 테스트
`node --test tests/cms.test.cjs`
Node.js 및 Redis REST 모의 어댑터를 사용합니다. 실제 Vercel/Redis 자원은 설정 후 별도 검증 필요.
기존 홈페이지에 문제가 생길 경우 변경 이전 커밋으로 Vercel 롤백하거나 GitHub revert. 콘텐츠 오류는 관리자 최근 승인 이력에서 이전 승인본을 불러와 다시 승인.
