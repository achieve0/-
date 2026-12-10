-- 나사렛대학교 앵커사업단 프로젝트 관리 앱
-- Supabase SQL Editor에 이 파일 전체를 붙여 넣고 실행하세요.

-- 1. 프로젝트 테이블
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. 할 일 테이블
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  assignee text,
  due_date date,
  status text not null default 'todo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tasks_status_check
    check (status in ('todo', 'in-progress', 'done'))
);

-- 프로젝트별 할 일을 빠르게 찾기 위한 인덱스
create index if not exists tasks_project_id_idx on public.tasks(project_id);
create index if not exists tasks_due_date_idx on public.tasks(due_date);

-- updated_at을 자동으로 갱신하는 함수
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

-- 3. 로그인한 사용자가 자신의 데이터만 보도록 접근 정책 설정
alter table public.projects enable row level security;
alter table public.tasks enable row level security;

alter table public.projects add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.tasks add column if not exists owner_id uuid references auth.users(id) on delete cascade;
create index if not exists projects_owner_id_idx on public.projects(owner_id);
create index if not exists tasks_owner_id_idx on public.tasks(owner_id);

drop policy if exists projects_public_access on public.projects;
drop policy if exists projects_owner_access on public.projects;
create policy projects_owner_access on public.projects
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists tasks_public_access on public.tasks;
drop policy if exists tasks_owner_access on public.tasks;
create policy tasks_owner_access on public.tasks
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

grant select, insert, update, delete on public.projects, public.tasks to authenticated;
