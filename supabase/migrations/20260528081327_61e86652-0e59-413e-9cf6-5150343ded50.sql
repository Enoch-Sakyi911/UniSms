
-- ============ ENUMS ============
CREATE TYPE public.app_role AS ENUM ('admin', 'department_admin', 'course_rep', 'lecturer');
CREATE TYPE public.message_status AS ENUM ('pending', 'scheduled', 'sent', 'failed');

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============ USER ROLES (separate table, prevents privilege escalation) ============
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  scope_department TEXT,
  scope_course TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role, scope_department, scope_course)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- ============ SECURITY DEFINER HELPERS ============
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin')
$$;

-- Can the user access a given student record (used in RLS)?
CREATE OR REPLACE FUNCTION public.can_access_student(_user_id UUID, _department TEXT, _course TEXT)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    -- Admin: everything
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin')
    OR
    -- Department admin: matching department
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = 'department_admin'
        AND scope_department IS NOT DISTINCT FROM _department
    )
    OR
    -- Lecturer: matching department OR matching course
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = 'lecturer'
        AND (
          (scope_course IS NOT NULL AND scope_course = _course)
          OR (scope_department IS NOT NULL AND scope_department = _department)
        )
    )
    OR
    -- Course rep: matching course
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = _user_id AND role = 'course_rep'
        AND scope_course IS NOT NULL AND scope_course = _course
    )
$$;

-- ============ STUDENTS ============
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  index_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone_number TEXT NOT NULL,
  faculty TEXT,
  department TEXT,
  course TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_students_index_number ON public.students(index_number);
CREATE INDEX idx_students_department ON public.students(department);
CREATE INDEX idx_students_course ON public.students(course);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT ALL ON public.students TO service_role;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

-- ============ MESSAGES ============
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_emergency BOOLEAN NOT NULL DEFAULT false,
  scheduled_for TIMESTAMPTZ,
  status public.message_status NOT NULL DEFAULT 'sent',
  recipient_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_messages_sender ON public.messages(sender_id);
CREATE INDEX idx_messages_created ON public.messages(created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- ============ MESSAGE RECIPIENTS ============
CREATE TABLE public.message_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_index_number TEXT NOT NULL,
  student_phone TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'sent',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_recipients_message ON public.message_recipients(message_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_recipients TO authenticated;
GRANT ALL ON public.message_recipients TO service_role;
ALTER TABLE public.message_recipients ENABLE ROW LEVEL SECURITY;

-- ============ RLS POLICIES ============

-- profiles: users see/update their own; admins see all
CREATE POLICY "Profiles - view own or admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin(auth.uid()));
CREATE POLICY "Profiles - update own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id);
CREATE POLICY "Profiles - insert own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);
CREATE POLICY "Profiles - admin manage" ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- user_roles: users see their own roles; only admins can manage
CREATE POLICY "Roles - view own" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin(auth.uid()));
CREATE POLICY "Roles - admin manage" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- students: scoped via can_access_student
CREATE POLICY "Students - scoped view" ON public.students
  FOR SELECT TO authenticated
  USING (public.can_access_student(auth.uid(), department, course));
CREATE POLICY "Students - scoped insert" ON public.students
  FOR INSERT TO authenticated
  WITH CHECK (public.can_access_student(auth.uid(), department, course));
CREATE POLICY "Students - scoped update" ON public.students
  FOR UPDATE TO authenticated
  USING (public.can_access_student(auth.uid(), department, course));
CREATE POLICY "Students - admin/dept delete" ON public.students
  FOR DELETE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'department_admin'
        AND ur.scope_department = department
    )
  );

-- messages: sender sees own; admin sees all
CREATE POLICY "Messages - sender or admin view" ON public.messages
  FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Messages - authenticated insert" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid());
CREATE POLICY "Messages - sender update" ON public.messages
  FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "Messages - admin delete" ON public.messages
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- message_recipients
CREATE POLICY "Recipients - via message visibility" ON public.message_recipients
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id
        AND (m.sender_id = auth.uid() OR public.is_admin(auth.uid()))
    )
  );
CREATE POLICY "Recipients - insert via own message" ON public.message_recipients
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id AND m.sender_id = auth.uid()
    )
  );

-- ============ TRIGGERS ============

-- updated_at maintenance
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER trg_profiles_touch BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_students_touch BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
