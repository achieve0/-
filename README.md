# 나사렛대학교 앵커사업단 업무관리 웹앱

프로젝트와 프로젝트별 할 일을 관리하는 간단한 웹앱입니다.

## 포함 기능

- Supabase 이메일 로그인 및 계정 만들기
- 프로젝트 등록, 조회, 수정, 삭제
- 할 일 등록, 수정, 삭제
- 할 일 상태 변경: 할 일 / 진행 중 / 완료
- 마감일 달력 표시

## Supabase 설정

1. Supabase 프로젝트의 SQL Editor에서 `supabase-schema.sql`을 실행합니다.
2. `app.js`의 `SUPABASE_URL`과 공개용 `SUPABASE_PUBLISHABLE_KEY`를 본인 프로젝트 값으로 확인합니다.
3. `index.html`을 정적 호스팅으로 배포합니다.

`service_role` 키, 비밀번호, 세션 토큰은 이 저장소에 넣지 않습니다. 브라우저에서 사용하는 `sb_publishable_...` 키는 공개용 키이며, 데이터 보호는 Supabase RLS 정책으로 처리합니다.
