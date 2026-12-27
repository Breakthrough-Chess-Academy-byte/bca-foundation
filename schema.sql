begin;
create table public.bca_people (
 id uuid primary key references auth.users, name text not null check(length(name) between 2 and 40),
 role text not null check(role in ('admin','manager','coach','student'))
);
create table public.bca_rooms (
 code text primary key check(code ~ '^[0-9]{5}$'), owner_id uuid not null references public.bca_people,
 title text not null, cfg jsonb not null default '{}'
);
create table public.bca_work (
 code text references public.bca_rooms, id uuid references public.bca_people,
 p jsonb, lv jsonb, seen bigint default 0, primary key(code,id)
);
alter table public.bca_people enable row level security;
alter table public.bca_rooms enable row level security;
alter table public.bca_work enable row level security;
revoke all on public.bca_people,public.bca_rooms,public.bca_work from anon,authenticated;
grant select on public.bca_people,public.bca_rooms,public.bca_work to authenticated;
grant insert(code,title,owner_id) on public.bca_rooms to authenticated;
create schema bca_private;
create function bca_private.staff(owner_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.bca_people where id=auth.uid() and
 (role in ('admin','manager') or (role='coach' and id=owner_id)))
$$;
create function bca_private.controls(g text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.bca_rooms where code=g and bca_private.staff(owner_id))
$$;
create policy work_read on public.bca_work for select to authenticated using(id=auth.uid() or bca_private.controls(code));
create policy people_read on public.bca_people for select to authenticated using(id=auth.uid() or exists(select from public.bca_work w where w.id=bca_people.id and bca_private.controls(w.code)));
create policy rooms_read on public.bca_rooms for select to authenticated using(bca_private.staff(owner_id) or exists(select from public.bca_work w where w.code=bca_rooms.code and w.id=auth.uid()));
create policy rooms_create on public.bca_rooms for insert to authenticated with check(owner_id=auth.uid() and bca_private.staff(owner_id));
create function public.bca_save(g text, patch jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if jsonb_typeof(patch) is distinct from 'object' or length(patch::text)>100000 then raise exception 'invalid'; end if;
 if bca_private.controls(g) then
 update public.bca_rooms set cfg=cfg||patch where code=g;
 else
 update public.bca_work set p=coalesce(patch->'p',p),lv=coalesce(patch->'lv',lv),
 seen=case when patch->>'off'='true' then 0 else floor(extract(epoch from now())*1000) end
 where code=g and id=auth.uid() and exists(select from public.bca_people where id=auth.uid() and role='student');
 if not found then raise exception 'forbidden'; end if;
 end if;
end $$;
revoke execute on function public.bca_save(text,jsonb) from public,anon;
grant execute on function public.bca_save(text,jsonb) to authenticated;
alter publication supabase_realtime add table public.bca_rooms,public.bca_work,public.bca_people;
commit;
