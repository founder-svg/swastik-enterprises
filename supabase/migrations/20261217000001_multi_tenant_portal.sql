-- Multi-tenant Customer Portal schema: per-company workspaces, plots, and telemetry.
-- Uses strict Row-Level Security (RLS) so each customer only sees/edits their own company_slug.

create table if not exists public.tenant_workspaces (
  id uuid primary key default gen_random_uuid(),
  company_slug text unique not null,
  company_name text not null,
  contact_name text not null,
  phone text not null,
  email text not null,
  address text,
  logo_url text,
  whatsapp_number text,
  instagram_url text,
  status text not null default 'Pending Payment' check (status in ('Active', 'Pending Payment', 'Suspended')),
  payment_ref text,
  amount_paid numeric(12, 2) not null default 0,
  cad_file_name text,
  cad_file_format text,
  plot_count integer not null default 0,
  calibrated boolean not null default false,
  published boolean not null default false,
  owner_user_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tenant_workspaces_owner on public.tenant_workspaces (owner_user_id);
create index if not exists idx_tenant_workspaces_status on public.tenant_workspaces (status);

create table if not exists public.tenant_plots (
  id uuid primary key default gen_random_uuid(),
  company_slug text not null references public.tenant_workspaces(company_slug) on delete cascade,
  plot_number text not null,
  zone text not null default '2 BHK',
  status text not null default 'Available' check (status in ('Available', 'Booked', 'Sold', 'Hold', 'Reserved')),
  area_sq_yds numeric(10, 2),
  area_sq_ft numeric(10, 2),
  facing text,
  price_inr numeric(14, 2),
  vertices jsonb,
  updated_at timestamptz not null default now(),
  unique (company_slug, plot_number)
);

create index if not exists idx_tenant_plots_company on public.tenant_plots (company_slug);

create table if not exists public.diagnostic_issues (
  id text primary key,
  company_slug text not null,
  company_name text not null,
  category text not null,
  severity text not null check (severity in ('Critical', 'Warning', 'Resolved')),
  message text not null,
  stack_or_meta text,
  reported_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_diagnostic_issues_company_sev on public.diagnostic_issues (company_slug, severity);

-- Enable RLS
alter table public.tenant_workspaces enable row level security;
alter table public.tenant_plots enable row level security;
alter table public.diagnostic_issues enable row level security;

-- Policies for tenant_workspaces
create policy "Public can view published workspaces"
  on public.tenant_workspaces for select to anon, authenticated
  using (published = true);

create policy "Owners can view and update own workspace"
  on public.tenant_workspaces for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

create policy "Swastik staff manage all workspaces"
  on public.tenant_workspaces for all to authenticated
  using (public.current_user_role() in ('super_admin', 'admin', 'technician'))
  with check (public.current_user_role() in ('super_admin', 'admin', 'technician'));

-- Policies for tenant_plots
create policy "Public can view plots of published workspaces"
  on public.tenant_plots for select to anon, authenticated
  using (
    exists (
      select 1 from public.tenant_workspaces w
      where w.company_slug = tenant_plots.company_slug and w.published = true
    )
  );

create policy "Workspace owners manage own plots"
  on public.tenant_plots for all to authenticated
  using (
    exists (
      select 1 from public.tenant_workspaces w
      where w.company_slug = tenant_plots.company_slug and w.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.tenant_workspaces w
      where w.company_slug = tenant_plots.company_slug and w.owner_user_id = (select auth.uid())
    )
  );

create policy "Swastik staff manage all plots"
  on public.tenant_plots for all to authenticated
  using (public.current_user_role() in ('super_admin', 'admin', 'technician'))
  with check (public.current_user_role() in ('super_admin', 'admin', 'technician'));

-- Policies for diagnostic_issues
create policy "Authenticated users can report issues"
  on public.diagnostic_issues for insert to authenticated
  with check (true);

create policy "Technicians and super admins manage issues"
  on public.diagnostic_issues for all to authenticated
  using (public.current_user_role() in ('technician', 'super_admin'))
  with check (public.current_user_role() in ('technician', 'super_admin'));
