-- 드림낙서 2 추가 기능 마이그레이션
-- 기존 원고/게시판 자료는 보존합니다. Supabase SQL Editor에서 한 번 실행하세요.

-- 2) 작가 약력 저장소: 원문 테이블은 RLS로 직접 접근을 차단하고 RPC만 사용합니다.
create table if not exists public.dd2_private_v1_bios (
  author_name text primary key references public.dd2_private_v1_authors(author_name) on delete cascade,
  headline text not null default '',
  education text not null default '',
  intro text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.dd2_private_v1_bios enable row level security;
revoke all on table public.dd2_private_v1_bios from anon, authenticated;

create or replace function public.dd2_v1_bio_list()
returns setof jsonb language sql security definer set search_path = pg_catalog
as $$
  select jsonb_build_object('author_name', author_name, 'headline', headline,
    'education', education, 'intro', intro, 'updated_at', updated_at)
  from public.dd2_private_v1_bios order by author_name;
$$;

create or replace function public.dd2_v1_bio_get(p_author_name text, p_pin text)
returns jsonb language plpgsql security definer set search_path = pg_catalog
as $$
declare v_hash text; v_row public.dd2_private_v1_bios%rowtype;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name=p_author_name;
  if not found or coalesce(v_hash,'')='' or extensions.crypt(p_pin,v_hash)<>v_hash then
    raise exception '작가 본인 인증에 실패했습니다.';
  end if;
  select * into v_row from public.dd2_private_v1_bios where author_name=p_author_name;
  if not found then return jsonb_build_object('headline','','education','','intro',''); end if;
  return jsonb_build_object('headline',v_row.headline,'education',v_row.education,'intro',v_row.intro,'updated_at',v_row.updated_at);
end;
$$;

create or replace function public.dd2_v1_bio_save(
  p_author_name text, p_pin text, p_headline text default '', p_education text default '', p_intro text default ''
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare v_hash text;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name=p_author_name;
  if not found or coalesce(v_hash,'')='' or extensions.crypt(p_pin,v_hash)<>v_hash then
    raise exception '작가 본인 인증에 실패했습니다.';
  end if;
  insert into public.dd2_private_v1_bios(author_name,headline,education,intro,updated_at)
  values(p_author_name,left(coalesce(p_headline,''),160),left(coalesce(p_education,''),3000),left(coalesce(p_intro,''),5000),now())
  on conflict(author_name) do update set headline=excluded.headline, education=excluded.education,
    intro=excluded.intro, updated_at=now();
  return true;
end;
$$;

create or replace function public.dd2_v1_bio_delete(p_author_name text, p_pin text)
returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare v_hash text;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name=p_author_name;
  if not found or coalesce(v_hash,'')='' or extensions.crypt(p_pin,v_hash)<>v_hash then
    raise exception '작가 본인 인증에 실패했습니다.';
  end if;
  delete from public.dd2_private_v1_bios where author_name=p_author_name;
  return true;
end;
$$;

create or replace function public.dd2_v1_admin_bio_list()
returns setof jsonb language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  return query select jsonb_build_object('author_name',a.author_name,'headline',coalesce(b.headline,''),
    'education',coalesce(b.education,''),'intro',coalesce(b.intro,''))
  from public.dd2_private_v1_authors a left join public.dd2_private_v1_bios b using(author_name)
  order by a.chapter_order;
end;
$$;

create or replace function public.dd2_v1_admin_bio_get(p_author_name text)
returns jsonb language plpgsql security definer set search_path = pg_catalog
as $$
declare v_row public.dd2_private_v1_bios%rowtype;
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  select * into v_row from public.dd2_private_v1_bios where author_name=p_author_name;
  if not found then return jsonb_build_object('headline','','education','','intro',''); end if;
  return jsonb_build_object('headline',v_row.headline,'education',v_row.education,'intro',v_row.intro);
end;
$$;

create or replace function public.dd2_v1_admin_bio_save(
 p_author_name text,p_headline text default '',p_education text default '',p_intro text default ''
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
begin
 if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
 if not exists(select 1 from public.dd2_private_v1_authors where author_name=p_author_name) then raise exception '저자를 찾을 수 없습니다.'; end if;
 insert into public.dd2_private_v1_bios(author_name,headline,education,intro,updated_at)
 values(p_author_name,left(coalesce(p_headline,''),160),left(coalesce(p_education,''),3000),left(coalesce(p_intro,''),5000),now())
 on conflict(author_name) do update set headline=excluded.headline,education=excluded.education,intro=excluded.intro,updated_at=now();
 return true;
end;
$$;

create or replace function public.dd2_v1_admin_bio_delete(p_author_name text)
returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
begin
 if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
 delete from public.dd2_private_v1_bios where author_name=p_author_name;
 return true;
end;
$$;

-- 3) 관리자 게시글/댓글. DB에서 UID를 확인하므로 브라우저에서 작성자명을 위조할 수 없습니다.
create or replace function public.dd2_v1_admin_board_post(p_title text,p_content text)
returns bigint language plpgsql security definer set search_path = pg_catalog
as $$
declare v_id bigint;
begin
 if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
 if length(trim(coalesce(p_title,'')))=0 or length(p_title)>120 then raise exception '제목을 1~120자로 입력해 주세요.'; end if;
 if length(trim(coalesce(p_content,'')))=0 or length(p_content)>4000 then raise exception '내용을 1~4000자로 입력해 주세요.'; end if;
 insert into public.dd2_private_v1_board(author_name,title,content)
 values('권순부선생님',trim(p_title),trim(p_content)) returning id into v_id;
 return v_id;
end;
$$;

create or replace function public.dd2_v1_admin_board_comment(p_post_id bigint,p_content text)
returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
begin
 if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
 if length(trim(coalesce(p_content,'')))=0 or length(p_content)>1000 then raise exception '댓글은 1~1000자로 입력해 주세요.'; end if;
 update public.dd2_private_v1_board set comments=comments||jsonb_build_array(jsonb_build_object(
   'author_name','권순부선생님','content',trim(p_content),'created_at',now())) where id=p_post_id;
 if not found then raise exception '게시글을 찾을 수 없습니다.'; end if;
 return true;
end;
$$;

-- 새 RPC 권한만 설정합니다.
revoke all on function public.dd2_v1_bio_list() from public;
revoke all on function public.dd2_v1_bio_get(text,text) from public;
revoke all on function public.dd2_v1_bio_save(text,text,text,text,text) from public;
revoke all on function public.dd2_v1_bio_delete(text,text) from public;
revoke all on function public.dd2_v1_admin_bio_list() from public,anon;
revoke all on function public.dd2_v1_admin_bio_get(text) from public,anon;
revoke all on function public.dd2_v1_admin_bio_save(text,text,text,text) from public,anon;
revoke all on function public.dd2_v1_admin_bio_delete(text) from public,anon;
revoke all on function public.dd2_v1_admin_board_post(text,text) from public,anon;
revoke all on function public.dd2_v1_admin_board_comment(bigint,text) from public,anon;
grant execute on function public.dd2_v1_bio_list() to anon,authenticated;
grant execute on function public.dd2_v1_bio_get(text,text) to anon,authenticated;
grant execute on function public.dd2_v1_bio_save(text,text,text,text,text) to anon,authenticated;
grant execute on function public.dd2_v1_bio_delete(text,text) to anon,authenticated;
grant execute on function public.dd2_v1_admin_bio_list() to authenticated;
grant execute on function public.dd2_v1_admin_bio_get(text) to authenticated;
grant execute on function public.dd2_v1_admin_bio_save(text,text,text,text) to authenticated;
grant execute on function public.dd2_v1_admin_bio_delete(text) to authenticated;
grant execute on function public.dd2_v1_admin_board_post(text,text) to authenticated;
grant execute on function public.dd2_v1_admin_board_comment(bigint,text) to authenticated;

-- 참고: 기존 미리보기 스냅샷에서 권순부 챕터를 제거하려면 관리자 로그인 후
-- '미리보기 저장 / 갱신' 버튼을 한 번 눌러 최신 공동저자 17인 기준으로 갱신하세요.


-- ============================================================
-- v2 추가: 기본 작가 약력, 게시판 말머리/공감, 접근 권한 보완
-- 이 파일은 기존 v1 마이그레이션을 포함하므로 최초/재실행 모두 사용할 수 있습니다.
-- ============================================================

-- 관리자 약력도 저장할 수 있도록 저자 테이블 FK를 제거합니다.
-- 권순부선생님은 공동저자가 아닌 관리자 프로필입니다.
alter table public.dd2_private_v1_bios
  drop constraint if exists dd2_private_v1_bios_author_name_fkey;

-- 공동저자에서는 권순부를 제외합니다. 게시판 과거 기록은 보존하되 관리자 이름으로 표시합니다.
delete from public.dd2_private_v1_authors where author_name = '권순부';
update public.dd2_private_v1_board set author_name='권순부선생님' where author_name='권순부';
update public.dd2_private_v1_board b
set comments = coalesce((
  select jsonb_agg(case when c->>'author_name'='권순부'
    then jsonb_set(c, '{author_name}', to_jsonb('권순부선생님'::text)) else c end)
  from jsonb_array_elements(b.comments) c
), '[]'::jsonb)
where b.comments @> '[{"author_name":"권순부"}]'::jsonb;
-- 기존 미리보기 스냅샷에서도 권순부 챕터만 제거하고 나머지 원고는 보존합니다.
update public.dd2_private_v1_preview p
set chapters = coalesce((
  select jsonb_agg(ch order by ord)
  from jsonb_array_elements(p.chapters) with ordinality as t(ch,ord)
  where ch->>'author_name' <> '권순부'
), '[]'::jsonb), published_at=now()
where p.singleton=true;

-- 기본 약력 17명 + 관리자 1명. 기존에 수정한 약력이 있다면 덮어쓰지 않습니다.
insert into public.dd2_private_v1_bios(author_name, headline, education, intro)
values
('권순부선생님', '국어 교사 · 인문사회영재 강사 · 독서 논술 지도사 · 진로·진학 교육 전문가', '천안서여자중학교 국어 교사로 재직 중이며, 충청남도천안교육지원청 고입전형위원 및 영재교육원 인문사회영재 강사로 활동하고 있음.', '현장 경험을 바탕으로 학생과 일반인의 독서 경험에 도움을 주고자 노력함.'),
('김도연', '꿈꾸는 것을 좋아하는 천안서여자중학교 3학년 학생', '천안서여자중학교 3학년 재학', '키가 커 소녀티를 벗은 듯하지만 꿈꾸는 것을 좋아함. 아직 명확한 꿈은 없으나 “늘 밝은 마음으로 매사에 최선을 다하자.”라는 다짐을 지키려 노력하며, 가끔 반복되는 일상에서 벗어나 여행을 떠나고 싶어 함.'),
('김예은', '연예인을 좋아하는 평범한 16세 소녀', '천안서여자중학교 재학', '천안서여자중학교에 다니고 있으며, 연예인을 좋아하는 평범한 16세 소녀.'),
('문정원', '외교관을 꿈꾸는 학생', '', '독서를 즐기고 바이올린 선율이 조금 나아졌을 때 작은 행복을 느낌. ‘스마트한 머리와 따뜻한 마음’을 모토로 성실하게 생활하려 노력함.'),
('서가은', '단점만큼 장점도 많은 천안서여자중학교 2학년 학생', '천안서여자중학교 2학년 재학', '귀찮은 일을 싫어해 가끔 게으르기도 하지만 해야 할 일은 묵묵히 해내는 스타일이며, 단점만큼 장점도 많은 아이.'),
('서은비', '조용하지만 밝고 쾌활한 학생', '천안서여자중학교 재학', '조용하고 과묵해 보이지만 속은 밝고 쾌활함. 성실하고 책임감이 강해 맡은 일을 말없이 해내며, 천안서여자중학교에 재학 중.'),
('신지효', '생명 과학 분야 변리사를 꿈꾸는 긍정의 아이콘', '초등학교부터 중학교까지 학급 임원을 맡았으며, 일본어 동아리와 영어 자율동아리 회장으로 활동 중', '초등학교부터 중학교까지 학급 임원을 맡으며 학교·학급 행사에 적극적으로 참여하는 ‘긍정의 아이콘’. 생명 과학 관련 도서를 읽고 지식을 쌓아 생명 과학 분야 변리사를 꿈꿈.'),
('왕서연', '다양한 경험을 통해 꿈을 찾고 싶은 학생', '2000년 천안에서 태어나 계속 천안에서 살고 있음.', '운동을 좋아하고 잘하며, 기타 연주·여행·사진 촬영을 즐김. 다양한 경험을 통해 꿈을 찾고 싶어 함.'),
('우수연', '발랄하고 생기 넘치는 16세 학생', '', '조금 투덜거리더라도 맡은 일을 묵묵히 해내며, 완벽함을 추구하지만 친구들 사이에서는 ‘허당’으로 불림.'),
('이다정', '이루고 싶은 일이 많은 16세 소녀', '', '소망을 이루기 위해 현재 주어진 일을 조금씩 해내며 나아가고 있고, 힘든 주변 사람들에게 웃음으로 다가가는 좋은 친구가 되려 함.'),
('이서희', '여러 분야에 도전하는 밝고 긍정적인 소녀', '', '여러 분야에 관심이 많아 이것저것 도전하기를 좋아하며, 이따금 실패나 좌절을 겪어도 항상 긍정적으로 해내려 하는 밝은 소녀.'),
('이수빈', '의욕이 넘치는 15세 학생', '단란한 가족의 장녀', '단란한 가족의 장녀로 사랑받으며 자라는 15세 학생. 실천을 어려워하지만 의욕이 넘치고, 할 것과 하고 싶은 것이 많음.'),
('이수정', '아나운서를 꿈꾸는 무한긍정의 아이콘', '', '활달한 성격과 웃는 얼굴의 긍정 에너지로 친구들에게 SNS 웃음 이모티콘을 닮았다는 말을 들음. 친구들의 이야기를 잘 들어주고 꿈을 향해 꾸준히 노력하는 ‘무한긍정의 아이콘’.'),
('지한영', '생명 과학 분야에 관심이 많은 학생', '', '생명 과학 분야에 관심이 많으며, 책에서 얻은 깨달음을 친구들과 후배들에게 나눠주고 싶은 꿈을 가짐.'),
('최예주', '의외로 엉뚱하고 귀여운 마스코트', '', '올바른 판단력과 꼼꼼함을 갖췄으며, 가끔 일상에서 자유를 원해 생각 밖의 모습을 보이는 의외의 엉뚱하고 귀여운 ‘귀요미’ 마스코트.'),
('한도연', '호기심이 가득하고 내일을 기대하는 15세 학생', '', '모든 것에 관심이 많고 호기심이 가득하며 재미있으면 취미로 삼는 15세 학생. 하루하루가 재미있고 내일을 기대한다는 점에서 다른 또래와 다르다고 생각함.'),
('한수연', '흥과 재치, 용기와 카리스마를 지닌 리더', '', '활발하고 장난기 넘치며 흥과 재치로 사람들을 즐겁게 하는 리더십 있는 소녀. 아닌 건 아니라고 말할 줄 아는 용기와 냉철하고 카리스마 있는 면모도 지님.'),
('황희진', '웃음과 즐거움을 추구하는 드림 리스트의 소유자', '', '사소한 일부터 세계 일주·현지인처럼 살아보기 등 불가능해 보이는 일까지 하고 싶은 일이 많은 학생. 고등학교 진학 직전인 16세에 이루고 싶은 드림 리스트가 가득 차 있으며, 웃음과 즐거움을 추구하고 “내일 지구가 없어진다고 해도 한 그루의 사과나무를 심을 생각”이라는 포부를 밝힘.')
on conflict (author_name) do nothing;

-- 게시판 말머리와 공감 수. 기존 게시글은 기본 말머리/공감 0으로 유지합니다.
alter table public.dd2_private_v1_board
  add column if not exists category text not null default '응원·공감';
alter table public.dd2_private_v1_board
  add column if not exists likes_count integer not null default 0;

-- 게시글 목록에 말머리/공감 수를 포함합니다.
create or replace function public.dd2_v1_board_list()
returns setof jsonb language sql security definer set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'id', id, 'author_name', author_name, 'title', title,
    'content', content, 'comments', comments, 'created_at', created_at,
    'category', category, 'likes_count', likes_count
  ) from public.dd2_private_v1_board order by created_at desc, id desc;
$$;

-- 일반 저자 게시글 등록: PIN 검증과 말머리 검증을 서버에서 수행합니다.
create or replace function public.dd2_v1_board_post_v2(
  p_author_name text, p_pin text, p_title text, p_content text, p_category text
) returns bigint language plpgsql security definer set search_path = pg_catalog
as $$
declare v_hash text; v_id bigint;
begin
  select pin_hash into v_hash from public.dd2_private_v1_authors where author_name=p_author_name;
  if not found or coalesce(v_hash,'')='' or extensions.crypt(p_pin,v_hash)<>v_hash then
    raise exception '작성자 PIN 인증에 실패했습니다.';
  end if;
  if length(trim(coalesce(p_title,'')))=0 or length(p_title)>120 then raise exception '제목을 확인해 주세요.'; end if;
  if length(trim(coalesce(p_content,'')))=0 or length(p_content)>4000 then raise exception '내용을 확인해 주세요.'; end if;
  if p_category not in ('응원·공감','가편집 의견','16세 낙서 소환','출판·표지 아이디어') then raise exception '올바르지 않은 말머리입니다.'; end if;
  insert into public.dd2_private_v1_board(author_name,title,content,category)
  values(p_author_name,trim(p_title),trim(p_content),p_category) returning id into v_id;
  return v_id;
end;
$$;

-- 관리자 게시글 등록: 작성자명은 클라이언트 값이 아니라 DB에서 고정합니다.
create or replace function public.dd2_v1_admin_board_post_v2(p_title text,p_content text,p_category text)
returns bigint language plpgsql security definer set search_path = pg_catalog
as $$
declare v_id bigint;
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  if length(trim(coalesce(p_title,'')))=0 or length(p_title)>120 then raise exception '제목을 확인해 주세요.'; end if;
  if length(trim(coalesce(p_content,'')))=0 or length(p_content)>4000 then raise exception '내용을 확인해 주세요.'; end if;
  if p_category not in ('응원·공감','가편집 의견','16세 낙서 소환','출판·표지 아이디어') then raise exception '올바르지 않은 말머리입니다.'; end if;
  insert into public.dd2_private_v1_board(author_name,title,content,category)
  values('권순부선생님',trim(p_title),trim(p_content),p_category) returning id into v_id;
  return v_id;
end;
$$;

-- 공감 수 증가. 게시글 ID만 받아 서버에서 원자적으로 1 증가시킵니다.
create or replace function public.dd2_v1_board_like(p_post_id bigint)
returns integer language plpgsql security definer set search_path = pg_catalog
as $$
declare v_count integer;
begin
  update public.dd2_private_v1_board set likes_count=likes_count+1 where id=p_post_id returning likes_count into v_count;
  if not found then raise exception '게시글을 찾을 수 없습니다.'; end if;
  return v_count;
end;
$$;

-- 관리자 약력 목록은 공동저자 17명과 별도 관리자 프로필을 함께 반환합니다.
create or replace function public.dd2_v1_admin_bio_list()
returns setof jsonb language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
  return query
    select jsonb_build_object('author_name',a.author_name,'headline',coalesce(b.headline,''),'education',coalesce(b.education,''),'intro',coalesce(b.intro,''))
    from public.dd2_private_v1_authors a left join public.dd2_private_v1_bios b on b.author_name=a.author_name
    union all
    select jsonb_build_object('author_name',b.author_name,'headline',b.headline,'education',b.education,'intro',b.intro)
    from public.dd2_private_v1_bios b where b.author_name='권순부선생님'
    order by 1;
end;
$$;

create or replace function public.dd2_v1_admin_bio_save(
 p_author_name text,p_headline text default '',p_education text default '',p_intro text default ''
) returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
begin
 if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
 if not exists(select 1 from public.dd2_private_v1_authors where author_name=p_author_name) and p_author_name<>'권순부선생님' then raise exception '저자를 찾을 수 없습니다.'; end if;
 insert into public.dd2_private_v1_bios(author_name,headline,education,intro,updated_at)
 values(p_author_name,left(coalesce(p_headline,''),160),left(coalesce(p_education,''),3000),left(coalesce(p_intro,''),5000),now())
 on conflict(author_name) do update set headline=excluded.headline,education=excluded.education,intro=excluded.intro,updated_at=now();
 return true;
end;
$$;

create or replace function public.dd2_v1_admin_bio_delete(p_author_name text)
returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
begin
 if auth.uid() is distinct from '3e499c7d-71b3-4ab6-8c98-8f19be3be79a'::uuid then raise exception '관리자 권한이 필요합니다.'; end if;
 if p_author_name<>'권순부선생님' and not exists(select 1 from public.dd2_private_v1_authors where author_name=p_author_name) then raise exception '저자를 찾을 수 없습니다.'; end if;
 delete from public.dd2_private_v1_bios where author_name=p_author_name;
 return true;
end;
$$;

-- 약력 전체 목록은 공개하지 않습니다. 작가는 자신의 PIN으로 본인 약력만 조회합니다.
revoke all on function public.dd2_v1_bio_list() from public, anon, authenticated;
revoke all on function public.dd2_v1_board_list() from public;
revoke all on function public.dd2_v1_board_post_v2(text,text,text,text,text) from public;
revoke all on function public.dd2_v1_admin_board_post_v2(text,text,text) from public, anon;
revoke all on function public.dd2_v1_board_like(bigint) from public;
revoke all on function public.dd2_v1_admin_bio_list() from public, anon;
revoke all on function public.dd2_v1_admin_bio_save(text,text,text,text) from public, anon;
revoke all on function public.dd2_v1_admin_bio_delete(text) from public, anon;
grant execute on function public.dd2_v1_board_list() to anon, authenticated;
grant execute on function public.dd2_v1_board_post_v2(text,text,text,text,text) to anon, authenticated;
grant execute on function public.dd2_v1_admin_board_post_v2(text,text,text) to authenticated;
grant execute on function public.dd2_v1_board_like(bigint) to anon, authenticated;
grant execute on function public.dd2_v1_admin_bio_list() to authenticated;
grant execute on function public.dd2_v1_admin_bio_save(text,text,text,text) to authenticated;
grant execute on function public.dd2_v1_admin_bio_delete(text) to authenticated;
