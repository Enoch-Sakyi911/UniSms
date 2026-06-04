## Role-Based University SMS Notification System

A full-stack TanStack Start app with Lovable Cloud backend, role-based access control, and a modern indigo/white dashboard UI.

### 1. Backend (Lovable Cloud)

**Enable Lovable Cloud** for auth, database, and server functions.

**Database schema (migrations):**
- `profiles` — id (FK auth.users), full_name, faculty, department, course, phone
- `app_role` enum — `admin`, `department_admin`, `course_rep`, `lecturer`
- `user_roles` — id, user_id, role, scope_department, scope_course (separate table — never on profiles, to prevent privilege escalation)
- `students` — id, **index_number (unique)**, name, phone_number, faculty, department, course, created_at
- `messages` — id, sender_id, body, is_emergency, scheduled_for (nullable), status (`pending`/`sent`/`failed`), created_at
- `message_recipients` — id, message_id, student_id, delivery_status
- Security-definer function `has_role(_user_id, _role)` and helpers `is_admin()`, `can_access_student(student_id)` for RLS
- RLS policies enforcing:
  - Admin: full access
  - Department Admin: only students/messages in their department
  - Lecturer: only students in courses they teach (course scope)
  - Course Rep: only their own course's students
- Public-schema GRANTs for `authenticated` and `service_role`

**Server functions (`src/lib/*.functions.ts`):**
- `students.functions.ts` — list/search (index-number-first), create, update, delete, bulk import
- `messages.functions.ts` — send immediate, send emergency, schedule, list history
- `users.functions.ts` — admin-only: list/create/assign roles
- `import.functions.ts` — parse CSV/XLSX uploads and insert students (uses `papaparse` + `xlsx`)
- SMS sending is stubbed (logs + marks `sent`) — ready to wire to a real SMS provider later via a secret

All protected with `requireSupabaseAuth`; `attachSupabaseAuth` added to `src/start.ts`.

### 2. Frontend Routes (TanStack Router)

- `/login` — email/password sign-in (no profile collection — admin provisions users)
- `/_authenticated` — layout guard with `beforeLoad` + `supabase.auth.getUser()` hydration
  - `/_authenticated/dashboard` — role-scoped stat cards (students count, messages sent, emergencies, scheduled)
  - `/_authenticated/students` — table with **index-number-first search**, filters, edit/delete modals
  - `/_authenticated/import` — drag-drop CSV/XLSX upload with column mapping preview and import results
  - `/_authenticated/send` — compose message, recipient picker (by index/course/department, scoped by role), Emergency toggle, "Send now" / "Schedule for later" (datetime picker)
  - `/_authenticated/history` — sent/scheduled message list with status badges; emergencies highlighted red with "URGENT" badge
  - `/_authenticated/users` — **admin-only**, manage users + role assignments (gated via `_admin` pathless layout calling `hasRole('admin')`)
- `/` — redirects to `/dashboard` if signed in, else `/login`

### 3. UI / Design System

- **Palette (oklch in `src/styles.css`):** Indigo primary, white/slate surfaces, green success, red destructive/emergency, amber for scheduled
- **Typography:** Space Grotesk headings + Inter body
- **Layout:** Fixed shadcn `Sidebar` (collapsible-icon variant) with role-filtered nav items, top header with `SidebarTrigger`, user menu, sign-out
- **Components:** shadcn Card, Table, Dialog, Button, Badge, Input, Select, Switch, Tabs, Sonner toasts, lucide-react icons
- **Polish:** hover transitions, loading skeletons, toast feedback on every mutation, "URGENT" red badge + left-border accent on emergency rows, responsive (mobile sidebar collapses to sheet)
- All colors via semantic tokens — no hardcoded `text-white`/`bg-black`

### 4. Security & Validation

- All inputs validated with Zod (client + server function `inputValidator`)
- Roles checked server-side via `has_role()` in RLS, not just client-side route guards
- Index number uniqueness enforced at DB level
- Phone number format validated
- Service role key never exposed; admin client only in `*.server.ts`

### 5. Out of scope (can be added later)

- Real SMS gateway integration (Twilio/Hubtel/etc.) — currently stubbed; will need a secret + provider choice
- Email notifications, 2FA, password reset flow
- Bulk message templates, message analytics

Ready to build on approval.