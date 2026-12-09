-- Geo-calibration storage for the Super Admin "Geo-Align" tool.
-- One row per project: the 4 pinned WGS84 corner coordinates [lng, lat]
-- (TL, TR, BR, BL) plus the baked, fully geo-referenced GeoJSON
-- (site boundary + every parcel Polygon) produced from them.

create table public.geo_calibrations (
  project_slug text primary key,
  corners jsonb not null,
  geojson jsonb,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

alter table public.geo_calibrations enable row level security;

create policy "Anyone can view geo calibrations"
  on public.geo_calibrations for select to anon, authenticated
  using (true);

create policy "Super admins manage geo calibrations"
  on public.geo_calibrations for all to authenticated
  using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');
