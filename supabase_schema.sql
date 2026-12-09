-- 드림낙서 2 전용 추가 SQL (격리형 v1)
-- 중요: 기존 테이블/정책/함수/확장/스토리지를 수정하거나 삭제하지 않습니다.
-- 아래 dd2_private_v1_authors 테이블과 dd2_v1_* 함수만 새로 추가합니다.
-- pgcrypto가 extensions 스키마에 이미 설치되어 있어야 합니다.

create table if not exists public.dd2_private_v1_authors (
  author_name text primary key,
  chapter_order integer not null,
  essay_title text not null default '',
  doodle_quote text not null default '',
  youth_memory text not null default '',
  essay_body_html text not null default '',
  editor_note text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft','review','completed')),
  pin_hash text not null default '',
  last_accessed_at timestamptz,
  access_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.dd2_private_v1_authors enable row level security;
revoke all on table public.dd2_private_v1_authors from anon, authenticated;

insert into public.dd2_private_v1_authors(author_name, chapter_order)
values
('권순부',1),
('김도연',2),
('김예은',3),
('문정원',4),
('서가은',5),
('서은비',6),
('신지효',7),
('왕서연',8),
('우수연',9),
('이다정',10),
('이서희',11),
('이수빈',12),
('이수정',13),
('지한영',14),
('최예주',15),
('한도연',16),
('한수연',17),
('황희진',18)
on conflict (author_name) do nothing;

create or replace function public.dd2_v1_author_pin_status(p_author_name text)
returns jsonb language sql security definer
set search_path = pg_catalog
as $$
  select jsonb_build_object('has_pin', coalesce(pin_hash,'') <> '')
  from public.dd2_private_v1_authors where author_name = p_author_name;
$$;

create or replace function public.dd2_v1_author_get(p_author_name text, p_pin text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog
as $$
declare v_row public.dd2_private_v1_authors%rowtype;
begin
  select * into v_row from public.dd2_private_v1_authors where author_name=p_author_name;
  if not found then raise exception '저자를 찾을 수 없습니다.'; end if;
  if coalesce(v_row.pin_hash,'') = '' or extensions.crypt(p_pin, v_row.pin_hash) <> v_row.pin_hash then
    raise exception 'PIN 인증에 실패했습니다.';
  end if;
  update public.dd2_private_v1_authors set last_accessed_at=now(), access_count=access_count+1
  where author_name=p_author_name;
  return jsonb_build_object(
    'author_name',v_row.author_name,'essay_title',v_row.essay_title,
    'doodle_quote',v_row.doodle_quote,'youth_memory',v_row.youth_memory,
    'essay_body_html',v_row.essay_body_html,'editor_note',v_row.editor_note,
    'attachments',v_row.attachments,'status',v_row.status,'updated_at',v_row.updated_at
  );
end;
$$;

create or replace function public.dd2_v1_author_save(
  p_author_name text, p_pin text, p_essay_title text default '',
  p_doodle_quote text default '', p_youth_memory text default '',
  p_essay_body_html text default '', p_editor_note text default '',
  p_attachments jsonb default '[]'::jsonb
)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
declare v_hash text;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name=p_author_name;
  if not found or coalesce(v_hash,'')='' or extensions.crypt(p_pin,v_hash)<>v_hash then
    raise exception 'PIN 인증에 실패했습니다.';
  end if;
  if octet_length(coalesce(p_essay_body_html,'')) > 500000 then raise exception '원고 본문이 너무 큽니다.'; end if;
  if octet_length(coalesce(p_attachments,'[]'::jsonb)::text) > 8500000 then raise exception '첨부 파일 총 용량이 제한을 초과했습니다.'; end if;
  update public.dd2_private_v1_authors set
    essay_title=left(coalesce(p_essay_title,''),500),
    doodle_quote=left(coalesce(p_doodle_quote,''),10000),
    youth_memory=left(coalesce(p_youth_memory,''),20000),
    essay_body_html=coalesce(p_essay_body_html,''),
    editor_note=left(coalesce(p_editor_note,''),10000),
    attachments=coalesce(p_attachments,'[]'::jsonb), status='draft', updated_at=now()
  where author_name=p_author_name;
  return true;
end;
$$;

create or replace function public.dd2_v1_admin_set_pin(p_author_name text, p_new_pin text)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then
    raise exception '관리자 권한이 필요합니다.';
  end if;
  if p_new_pin !~ '^[0-9]{4,12}$' then raise exception 'PIN은 숫자 4~12자리여야 합니다.'; end if;
  update public.dd2_private_v1_authors
  set pin_hash=extensions.crypt(p_new_pin, extensions.gen_salt('bf')), updated_at=now()
  where author_name=p_author_name;
  if not found then raise exception '저자를 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

create or replace function public.dd2_v1_admin_list()
returns setof jsonb language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  return query select jsonb_build_object(
    'author_name',author_name,'essay_title',essay_title,'doodle_quote',doodle_quote,
    'youth_memory',youth_memory,'essay_body_html',essay_body_html,'editor_note',editor_note,
    'attachments',attachments,'status',status,'last_accessed_at',last_accessed_at,
    'access_count',access_count,'updated_at',updated_at
  ) from public.dd2_private_v1_authors order by chapter_order;
end;
$$;

create or replace function public.dd2_v1_admin_update(
  p_author_name text, p_essay_title text default '', p_doodle_quote text default '',
  p_youth_memory text default '', p_essay_body_html text default '',
  p_editor_note text default '', p_attachments jsonb default '[]'::jsonb,
  p_status text default 'draft'
)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  if p_status not in ('draft','review','completed') then raise exception '잘못된 진행 상태입니다.'; end if;
  update public.dd2_private_v1_authors set
    essay_title=left(coalesce(p_essay_title,''),500), doodle_quote=left(coalesce(p_doodle_quote,''),10000),
    youth_memory=left(coalesce(p_youth_memory,''),20000), essay_body_html=coalesce(p_essay_body_html,''),
    editor_note=left(coalesce(p_editor_note,''),10000), attachments=coalesce(p_attachments,'[]'::jsonb),
    status=p_status, updated_at=now()
  where author_name=p_author_name;
  if not found then raise exception '저자를 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

create or replace function public.dd2_v1_admin_clear(p_author_name text)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  update public.dd2_private_v1_authors set
    essay_title='', doodle_quote='', youth_memory='', essay_body_html='', editor_note='',
    attachments='[]'::jsonb, status='draft', updated_at=now()
  where author_name=p_author_name;
  if not found then raise exception '저자를 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

-- 새로 만든 RPC만 권한 설정. 기존 함수 권한에는 손대지 않습니다.
revoke all on function public.dd2_v1_author_pin_status(text) from public;
revoke all on function public.dd2_v1_author_get(text,text) from public;
revoke all on function public.dd2_v1_author_save(text,text,text,text,text,text,text,jsonb) from public;
revoke all on function public.dd2_v1_admin_set_pin(text,text) from public, anon;
revoke all on function public.dd2_v1_admin_list() from public, anon;
revoke all on function public.dd2_v1_admin_update(text,text,text,text,text,text,jsonb,text) from public, anon;
revoke all on function public.dd2_v1_admin_clear(text) from public, anon;

grant execute on function public.dd2_v1_author_pin_status(text) to anon, authenticated;
grant execute on function public.dd2_v1_author_get(text,text) to anon, authenticated;
grant execute on function public.dd2_v1_author_save(text,text,text,text,text,text,text,jsonb) to anon, authenticated;
grant execute on function public.dd2_v1_admin_set_pin(text,text) to authenticated;
grant execute on function public.dd2_v1_admin_list() to authenticated;
grant execute on function public.dd2_v1_admin_update(text,text,text,text,text,text,jsonb,text) to authenticated;
grant execute on function public.dd2_v1_admin_clear(text) to authenticated;

-- 완료: 기존 dream_doodle_2_authors, dream_doodle_2_board 및 관련 정책/함수는 변경하지 않았습니다.

-- 저자 본인 최초 PIN 설정: 비어 있는 PIN에 대해서만 원자적으로 1회 등록합니다.
create or replace function public.dd2_v1_author_register_pin(p_author_name text, p_new_pin text)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if p_new_pin !~ '^[0-9]{4,12}$' then raise exception 'PIN은 숫자 4~12자리여야 합니다.'; end if;
  update public.dd2_private_v1_authors
  set pin_hash=extensions.crypt(p_new_pin, extensions.gen_salt('bf')), updated_at=now()
  where author_name=p_author_name and coalesce(pin_hash,'')='';
  if not found then raise exception '이미 PIN이 설정되어 있거나 저자를 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

-- 관리자 PIN 초기화: 기존 PIN 해시만 비우고 원고는 보존합니다.
create or replace function public.dd2_v1_admin_reset_pin(p_author_name text)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then
    raise exception '관리자 권한이 필요합니다.';
  end if;
  update public.dd2_private_v1_authors
  set pin_hash='', updated_at=now()
  where author_name=p_author_name;
  if not found then raise exception '저자를 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

revoke all on function public.dd2_v1_author_register_pin(text,text) from public;
revoke all on function public.dd2_v1_admin_reset_pin(text) from public, anon;
grant execute on function public.dd2_v1_author_register_pin(text,text) to anon, authenticated;
grant execute on function public.dd2_v1_admin_reset_pin(text) to authenticated;

-- 미리보기 발행 스냅샷: 공동저자 원고를 관리자가 저장한 시점의 내용으로 공개합니다.
-- 소통 게시판: 저자 PIN 인증을 거친 게시글/댓글만 등록할 수 있습니다.
-- 기존 프로젝트의 다른 테이블, 정책, 함수는 변경하지 않습니다.

create table if not exists public.dd2_private_v1_preview (
  singleton boolean primary key default true check (singleton = true),
  chapters jsonb not null default '[]'::jsonb,
  published_at timestamptz,
  published_by uuid
);
alter table public.dd2_private_v1_preview enable row level security;
revoke all on table public.dd2_private_v1_preview from anon, authenticated;
insert into public.dd2_private_v1_preview(singleton) values (true) on conflict (singleton) do nothing;

create table if not exists public.dd2_private_v1_board (
  id bigserial primary key,
  author_name text not null,
  title text not null,
  content text not null,
  comments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists dd2_private_v1_board_created_idx on public.dd2_private_v1_board(created_at desc);
alter table public.dd2_private_v1_board enable row level security;
revoke all on table public.dd2_private_v1_board from anon, authenticated;

create or replace function public.dd2_v1_preview_get()
returns jsonb language sql security definer
set search_path = pg_catalog
as $$
  select jsonb_build_object('chapters', chapters, 'published_at', published_at)
  from public.dd2_private_v1_preview where singleton = true;
$$;

create or replace function public.dd2_v1_admin_publish_preview()
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then
    raise exception '관리자 권한이 필요합니다.';
  end if;
  update public.dd2_private_v1_preview
  set chapters = coalesce((
    select jsonb_agg(jsonb_build_object(
      'author_name', author_name,
      'essay_title', essay_title,
      'doodle_quote', doodle_quote,
      'youth_memory', youth_memory,
      'essay_body_html', essay_body_html
    ) order by chapter_order)
    from public.dd2_private_v1_authors
  ), '[]'::jsonb),
  published_at = now(), published_by = auth.uid()
  where singleton = true;
  return true;
end;
$$;

create or replace function public.dd2_v1_board_list()
returns setof jsonb language sql security definer
set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'id', id, 'author_name', author_name, 'title', title,
    'content', content, 'comments', comments, 'created_at', created_at
  ) from public.dd2_private_v1_board order by created_at desc, id desc;
$$;

create or replace function public.dd2_v1_board_post(
  p_author_name text, p_pin text, p_title text, p_content text
)
returns bigint language plpgsql security definer
set search_path = pg_catalog
as $$
declare v_hash text; v_id bigint;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name = p_author_name;
  if not found or coalesce(v_hash,'') = '' or extensions.crypt(p_pin, v_hash) <> v_hash then
    raise exception '작성자 PIN 인증에 실패했습니다.';
  end if;
  if length(trim(coalesce(p_title,''))) = 0 or length(p_title) > 120 then raise exception '제목을 1~120자로 입력해 주세요.'; end if;
  if length(trim(coalesce(p_content,''))) = 0 or length(p_content) > 4000 then raise exception '내용을 1~4000자로 입력해 주세요.'; end if;
  insert into public.dd2_private_v1_board(author_name,title,content)
  values(p_author_name,trim(p_title),trim(p_content)) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.dd2_v1_board_comment(
  p_post_id bigint, p_author_name text, p_pin text, p_content text
)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
declare v_hash text;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name = p_author_name;
  if not found or coalesce(v_hash,'') = '' or extensions.crypt(p_pin, v_hash) <> v_hash then
    raise exception '작성자 PIN 인증에 실패했습니다.';
  end if;
  if length(trim(coalesce(p_content,''))) = 0 or length(p_content) > 1000 then raise exception '댓글은 1~1000자로 입력해 주세요.'; end if;
  update public.dd2_private_v1_board
  set comments = comments || jsonb_build_array(jsonb_build_object(
    'author_name', p_author_name, 'content', trim(p_content), 'created_at', now()
  ))
  where id = p_post_id;
  if not found then raise exception '게시글을 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

create or replace function public.dd2_v1_admin_board_delete(p_post_id bigint)
returns boolean language plpgsql security definer
set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then
    raise exception '관리자 권한이 필요합니다.';
  end if;
  delete from public.dd2_private_v1_board where id = p_post_id;
  if not found then raise exception '게시글을 찾을 수 없습니다.'; end if;
  return true;
end;
$$;

revoke all on function public.dd2_v1_preview_get() from public;
revoke all on function public.dd2_v1_admin_publish_preview() from public, anon;
revoke all on function public.dd2_v1_board_list() from public;
revoke all on function public.dd2_v1_board_post(text,text,text,text) from public;
revoke all on function public.dd2_v1_board_comment(bigint,text,text,text) from public;
revoke all on function public.dd2_v1_admin_board_delete(bigint) from public, anon;
grant execute on function public.dd2_v1_preview_get() to anon, authenticated;
grant execute on function public.dd2_v1_admin_publish_preview() to authenticated;
grant execute on function public.dd2_v1_board_list() to anon, authenticated;
grant execute on function public.dd2_v1_board_post(text,text,text,text) to anon, authenticated;
grant execute on function public.dd2_v1_board_comment(bigint,text,text,text) to anon, authenticated;
grant execute on function public.dd2_v1_admin_board_delete(bigint) to authenticated;
