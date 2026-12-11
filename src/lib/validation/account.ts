import { z } from "zod";
import { nameSchema } from "@/lib/validation/auth";

export const profileSchema = z.object({ name: nameSchema });
