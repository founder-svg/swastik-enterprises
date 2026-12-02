create extension if not exists "pgcrypto";
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create type public.user_role as enum ('super_admin', 'employee', 'customer');
create type public.plot_status as enum ('available', 'hold', 'reserved', 'sold', 'owner');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role public.user_role not null default 'customer',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  location_name text not null,
  center_lat double precision not null,
  center_lng double precision not null,
  default_zoom double precision not null default 17.5,
  primary_unit text not null default 'sq_yd',
  show_public_inventory boolean not null default false,
  gallery_images jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.plots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  plot_number text not null,
  zone_name text not null default 'Phase 1',
  facing text,
  geom extensions.geometry(Polygon, 4326),
  geojson jsonb not null,
  dimensions jsonb not null default '[]'::jsonb,
  calculated_area_sqft numeric(12, 2) not null default 0,
  override_area_sqft numeric(12, 2),
  rate_per_sqft numeric(12, 2) not null default 0,
  status public.plot_status not null default 'available',
  custom_color text not null default '#22c55e',
  public_label text,
  internal_notes text,
  assigned_customer_id uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  unique (project_id, plot_number)
);

create table public.plot_inquiries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  plot_id uuid references public.plots(id) on delete set null,
  customer_id uuid references public.profiles(id),
  lead_name text not null,
  lead_phone text not null,
  inquiry_type text not null default 'visit',
  status text not null default 'open',
  handled_by uuid references public.profiles(id),
  notes text,
  created_at timestamptz not null default now()
);

create index idx_plots_project_id on public.plots(project_id);
create index idx_plots_status on public.plots(status);
create index idx_plots_geom on public.plots using gist(geom);
create index idx_inquiries_project_id on public.plot_inquiries(project_id);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.plots enable row level security;
alter table public.plot_inquiries enable row level security;

create or replace function public.current_user_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create policy "Public can view projects" on public.projects for select to anon, authenticated using (true);
create policy "Public can submit inquiries" on public.plot_inquiries for insert to anon, authenticated with check (true);
create policy "Users read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Staff manage projects" on public.projects for all to authenticated using (public.current_user_role() = 'super_admin') with check (public.current_user_role() = 'super_admin');
create policy "Staff manage plots" on public.plots for update to authenticated using (public.current_user_role() in ('super_admin', 'employee')) with check (public.current_user_role() in ('super_admin', 'employee'));
create policy "Staff read inquiries" on public.plot_inquiries for select to authenticated using (public.current_user_role() in ('super_admin', 'employee') or customer_id = (select auth.uid()));

-- Public viewers receive only safe presentation fields. Internal notes, pricing,
-- and customer assignments remain available only through authenticated staff access.
create view public.public_plot_view as
select
  p.id,
  p.project_id,
  p.plot_number,
  p.zone_name,
  p.facing,
  p.geojson,
  p.dimensions,
  p.calculated_area_sqft,
  p.custom_color,
  p.public_label,
  case when pr.show_public_inventory then p.status else 'available'::public.plot_status end as status
from public.plots p
join public.projects pr on pr.id = p.project_id;

grant select on public.public_plot_view to anon, authenticated;

alter publication supabase_realtime add table public.plots;
