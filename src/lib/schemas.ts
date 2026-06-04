import { z } from "zod";

export const studentSchema = z.object({
  index_number: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(200),
  phone_number: z.string().trim().min(7).max(20),
  faculty: z.string().trim().max(100).optional().nullable(),
  department: z.string().trim().max(100).optional().nullable(),
  course: z.string().trim().max(100).optional().nullable(),
});
export type StudentInput = z.infer<typeof studentSchema>;

export const messageSchema = z.object({
  body: z.string().trim().min(1).max(1000),
  is_emergency: z.boolean().default(false),
  scheduled_for: z.string().datetime().optional().nullable(),
  recipient_ids: z.array(z.string().uuid()).min(1).max(5000),
});

export const roleEnum = z.enum(["admin", "department_admin", "course_rep", "lecturer"]);

export const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  full_name: z.string().trim().min(1).max(200),
  role: roleEnum,
  scope_department: z.string().trim().max(100).optional().nullable(),
  scope_course: z.string().trim().max(100).optional().nullable(),
});

export const bootstrapSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  full_name: z.string().trim().min(1).max(200),
});
