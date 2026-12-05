-- Fake demo data only. Never real student data.
--
-- WARNING: LOCAL DEVELOPMENT ONLY!
-- The 3 demo auth users below (founder, admin, mentor) and their passwords are for
-- local development only. They MUST NEVER exist in production.

-- 1. Fake local login users (auth.users + auth.identities + public.profiles)
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  is_sso_user,
  is_anonymous,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token,
  created_at,
  updated_at
)
values
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'founder@crygle.local',
    extensions.crypt('dev-founder-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Demo Founder"}'::jsonb,
    false,
    false,
    '',
    '',
    '',
    '',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '10000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'admin@crygle.local',
    extensions.crypt('dev-admin-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Demo Admin"}'::jsonb,
    false,
    false,
    '',
    '',
    '',
    '',
    now(),
    now()
  ),
  (
    '00000000-0000-4000-8000-000000000000',
    '10000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'mentor@crygle.local',
    extensions.crypt('dev-mentor-123', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Demo Mentor"}'::jsonb,
    false,
    false,
    '',
    '',
    '',
    '',
    now(),
    now()
  );

insert into auth.identities (
  id,
  user_id,
  identity_data,
  provider,
  provider_id,
  last_sign_in_at,
  created_at,
  updated_at
)
values
  (
    '10000000-0000-4000-8000-000000000101',
    '10000000-0000-4000-8000-000000000001',
    jsonb_build_object('sub', '10000000-0000-4000-8000-000000000001', 'email', 'founder@crygle.local'),
    'email',
    '10000000-0000-4000-8000-000000000001',
    now(),
    now(),
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000102',
    '10000000-0000-4000-8000-000000000002',
    jsonb_build_object('sub', '10000000-0000-4000-8000-000000000002', 'email', 'admin@crygle.local'),
    'email',
    '10000000-0000-4000-8000-000000000002',
    now(),
    now(),
    now()
  ),
  (
    '10000000-0000-4000-8000-000000000103',
    '10000000-0000-4000-8000-000000000003',
    jsonb_build_object('sub', '10000000-0000-4000-8000-000000000003', 'email', 'mentor@crygle.local'),
    'email',
    '10000000-0000-4000-8000-000000000003',
    now(),
    now(),
    now()
  );

insert into public.profiles (id, full_name, email, role, is_enabled)
values
  ('10000000-0000-4000-8000-000000000001', 'Demo Founder', 'founder@crygle.local', 'founder', true),
  ('10000000-0000-4000-8000-000000000002', 'Demo Admin', 'admin@crygle.local', 'admin', true),
  ('10000000-0000-4000-8000-000000000003', 'Demo Mentor', 'mentor@crygle.local', 'mentor', true);

-- 2. App settings (single row)
insert into public.app_settings (
  id,
  course_name,
  address,
  bank,
  phone,
  email,
  founder_name,
  founder_role
)
values (
  1,
  'Crygle Academy',
  'Jl. Contoh Kreatif No. 10, Jakarta Selatan',
  'BCA 1234567890 a.n. Crygle Academy (Demo)',
  '081200000000',
  'hello@crygle.local',
  'Demo Founder',
  'Founder'
);

-- 3. Four core programs
insert into public.programs (id, name, is_active)
values
  ('20000000-0000-4000-8000-000000000001', 'Illustration', true),
  ('20000000-0000-4000-8000-000000000002', 'UI/UX Design', true),
  ('20000000-0000-4000-8000-000000000003', 'Web Programming', true),
  ('20000000-0000-4000-8000-000000000004', '3D Design', true);

-- 4. Three class groups
insert into public.class_groups (id, name, program_id, mentor_id, whatsapp_group_url, is_active)
values
  (
    '30000000-0000-4000-8000-000000000001',
    'Illustration Saturday A',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000003',
    'https://chat.whatsapp.com/DemoInviteIllustrationA1',
    true
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'UI/UX Evening B',
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000003',
    'https://chat.whatsapp.com/DemoInviteUiUxB2',
    true
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'Web Dev Weekend C',
    '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000003',
    'https://chat.whatsapp.com/DemoInviteWebC3',
    true
  );

-- 5. Twelve invented demo students (two siblings share 081200000101)
insert into public.students (id, full_name, guardian_name, phone, email, grade)
values
  ('40000000-0000-4000-8000-000000000001', 'Alya Kusuma', 'Rina Kusuma', '081200000101', 'alya.demo@example.invalid', 'SMP 8'),
  ('40000000-0000-4000-8000-000000000002', 'Bima Kusuma', 'Rina Kusuma', '081200000101', null, 'SD 5'),
  ('40000000-0000-4000-8000-000000000003', 'Citra Wijaya', 'Hadi Wijaya', '081200000103', 'citra.demo@example.invalid', 'SMA 10'),
  ('40000000-0000-4000-8000-000000000004', 'Dimas Nugroho', 'Sari Nugroho', '081200000104', null, 'SMA 11'),
  ('40000000-0000-4000-8000-000000000005', 'Elena Permata', 'Budi Permata', '081200000105', 'elena.demo@example.invalid', 'Kuliah'),
  ('40000000-0000-4000-8000-000000000006', 'Farhan Hidayat', 'Dewi Hidayat', '081200000106', null, 'SMP 9'),
  ('40000000-0000-4000-8000-000000000007', 'Gita Maharani', 'Agus Maharani', '081200000107', 'gita.demo@example.invalid', 'SMA 12'),
  ('40000000-0000-4000-8000-000000000008', 'Hendra Saputra', 'Yanti Saputra', '081200000108', null, 'SMP 7'),
  ('40000000-0000-4000-8000-000000000009', 'Intan Lestari', 'Wawan Lestari', '081200000109', 'intan.demo@example.invalid', 'SMA 10'),
  ('40000000-0000-4000-8000-000000000010', 'Jovan Hartono', 'Lina Hartono', '081200000110', null, 'Kuliah'),
  ('40000000-0000-4000-8000-000000000011', 'Kirana Putri', 'Tono Putri', '081200000111', 'kirana.demo@example.invalid', 'SMP 8'),
  ('40000000-0000-4000-8000-000000000012', 'Lutfi Hakim', 'Maya Hakim', '081200000112', null, 'SMA 11');

-- 6. Demo registrations
insert into public.registrations (
  id,
  student_name,
  guardian_name,
  phone,
  email,
  grade,
  reason,
  mode,
  program_id,
  consent_given,
  dedupe_key
)
values
  (
    '50000000-0000-4000-8000-000000000001',
    'Alya Kusuma',
    'Rina Kusuma',
    '081200000101',
    'alya.demo@example.invalid',
    'SMP 8',
    'Suka menggambar karakter digital',
    'online',
    '20000000-0000-4000-8000-000000000001',
    true,
    'demo-dedupe-alya-illustration'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    'Bima Kusuma',
    'Rina Kusuma',
    '081200000101',
    null,
    'SD 5',
    'Ingin belajar animasi dan 3D',
    'offline',
    '20000000-0000-4000-8000-000000000004',
    true,
    'demo-dedupe-bima-3d'
  ),
  (
    '50000000-0000-4000-8000-000000000003',
    'Citra Wijaya',
    'Hadi Wijaya',
    '081200000103',
    'citra.demo@example.invalid',
    'SMA 10',
    'Persiapan portofolio desain UI/UX',
    'online',
    '20000000-0000-4000-8000-000000000002',
    true,
    'demo-dedupe-citra-uiux'
  ),
  (
    '50000000-0000-4000-8000-000000000004',
    'Kirana Putri',
    'Tono Putri',
    '081200000111',
    'kirana.demo@example.invalid',
    'SMP 8',
    'Belajar membuat website sederhana',
    'online',
    '20000000-0000-4000-8000-000000000003',
    true,
    'demo-dedupe-kirana-web'
  ),
  (
    '50000000-0000-4000-8000-000000000005',
    'Lutfi Hakim',
    'Maya Hakim',
    '081200000112',
    null,
    'SMA 11',
    'Jadwal bentrok dengan sekolah',
    'offline',
    '20000000-0000-4000-8000-000000000002',
    true,
    'demo-dedupe-lutfi-uiux'
  );

-- 7. Enrollments in every status (pending, active, rejected, graduated, stopped)
insert into public.enrollments (
  id,
  student_id,
  program_id,
  class_group_id,
  registration_id,
  source,
  source_key,
  status,
  monthly_fee,
  start_month,
  registered_on,
  course_started_on,
  finished_on
)
values
  -- Pending (registration)
  (
    '60000000-0000-4000-8000-000000000001',
    '40000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000004',
    null,
    '50000000-0000-4000-8000-000000000002',
    'registration',
    'demo-dedupe-bima-3d',
    'pending',
    0,
    '2026-12-01',
    '2026-12-01',
    null,
    null
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000011',
    '20000000-0000-4000-8000-000000000003',
    null,
    '50000000-0000-4000-8000-000000000004',
    'registration',
    'demo-dedupe-kirana-web',
    'pending',
    0,
    '2026-12-01',
    '2026-12-02',
    null,
    null
  ),
  -- Active (registration -> approved; started below as pending then updated for multi-row history)
  (
    '60000000-0000-4000-8000-000000000003',
    '40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    null,
    '50000000-0000-4000-8000-000000000001',
    'registration',
    'demo-dedupe-alya-illustration',
    'pending',
    0,
    '2026-10-01',
    '2026-09-20',
    null,
    null
  ),
  -- Active (manual)
  (
    '60000000-0000-4000-8000-000000000004',
    '40000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000003',
    'registration',
    'demo-dedupe-citra-uiux',
    'active',
    450000,
    '2026-11-01',
    '2026-10-25',
    '2026-11-02',
    null
  ),
  (
    '60000000-0000-4000-8000-000000000005',
    '40000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    null,
    'manual',
    null,
    'active',
    500000,
    '2026-10-01',
    '2026-09-28',
    '2026-10-03',
    null
  ),
  (
    '60000000-0000-4000-8000-000000000006',
    '40000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    null,
    'manual',
    null,
    'active',
    400000,
    '2026-11-01',
    '2026-10-29',
    '2026-11-01',
    null
  ),
  -- Second program for Alya Kusuma (multi-program student)
  (
    '60000000-0000-4000-8000-000000000007',
    '40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002',
    null,
    'manual',
    null,
    'active',
    450000,
    '2026-11-01',
    '2026-10-30',
    '2026-11-04',
    null
  ),
  -- Active imported needing fee + class group review (STU-7)
  (
    '60000000-0000-4000-8000-000000000008',
    '40000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000003',
    null,
    null,
    'import',
    'demo-import-farhan-web',
    'active',
    0,
    '2026-09-01',
    '2026-09-01',
    null,
    null
  ),
  -- Rejected
  (
    '60000000-0000-4000-8000-000000000009',
    '40000000-0000-4000-8000-000000000012',
    '20000000-0000-4000-8000-000000000002',
    null,
    '50000000-0000-4000-8000-000000000005',
    'registration',
    'demo-dedupe-lutfi-uiux',
    'rejected',
    0,
    '2026-11-01',
    '2026-11-10',
    null,
    '2026-11-12'
  ),
  -- Graduated (transitioned below from active to graduated for history)
  (
    '60000000-0000-4000-8000-000000000010',
    '40000000-0000-4000-8000-000000000007',
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    null,
    'import',
    'demo-import-gita-illustration',
    'active',
    400000,
    '2026-03-01',
    '2026-02-20',
    '2026-03-05',
    null
  ),
  (
    '60000000-0000-4000-8000-000000000011',
    '40000000-0000-4000-8000-000000000008',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000002',
    null,
    'manual',
    null,
    'graduated',
    450000,
    '2026-04-01',
    '2026-03-25',
    '2026-04-02',
    '2026-09-30'
  ),
  -- Stopped
  (
    '60000000-0000-4000-8000-000000000012',
    '40000000-0000-4000-8000-000000000009',
    '20000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000003',
    null,
    'manual',
    null,
    'stopped',
    500000,
    '2026-06-01',
    '2026-05-20',
    '2026-06-04',
    '2026-08-15'
  ),
  (
    '60000000-0000-4000-8000-000000000013',
    '40000000-0000-4000-8000-000000000010',
    '20000000-0000-4000-8000-000000000004',
    null,
    null,
    'import',
    'demo-import-jovan-3d',
    'stopped',
    0,
    '2026-05-01',
    '2026-05-01',
    null,
    '2026-07-01'
  );

-- Status transitions so enrollment_status_history shows multi-step history in demo data
update public.enrollments
set
  class_group_id = '30000000-0000-4000-8000-000000000001',
  monthly_fee = 400000,
  course_started_on = '2026-10-03',
  status = 'active'
where id = '60000000-0000-4000-8000-000000000003';

update public.enrollments
set
  finished_on = '2026-10-30',
  status = 'graduated'
where id = '60000000-0000-4000-8000-000000000010';
