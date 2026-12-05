import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEMO_USERS = [
  {
    email: "founder@crygle.local",
    password: "dev-founder-123",
    fullName: "Demo Founder",
    role: "founder" as const,
  },
  {
    email: "admin@crygle.local",
    password: "dev-admin-123",
    fullName: "Demo Admin",
    role: "admin" as const,
  },
  {
    email: "mentor@crygle.local",
    password: "dev-mentor-123",
    fullName: "Demo Mentor",
    role: "mentor" as const,
  },
];

async function main() {
  const { data: listed, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 100,
  });

  if (listError) {
    throw new Error(`Failed to list users: ${listError.message}`);
  }

  const existingByEmail = new Map(
    listed.users.map((u) => [(u.email ?? "").toLowerCase(), u])
  );

  let mentorUserId: string | null = null;

  for (const spec of DEMO_USERS) {
    const existing = existingByEmail.get(spec.email);
    let userId: string;

    if (existing) {
      userId = existing.id;
      console.log(`skip: ${spec.email} (already exists: ${userId})`);
    } else {
      const { data: created, error: createError } = await supabase.auth.admin.createUser({
        email: spec.email,
        password: spec.password,
        email_confirm: true,
        user_metadata: { full_name: spec.fullName },
      });

      if (createError || !created.user) {
        throw new Error(`Failed to create ${spec.email}: ${createError?.message}`);
      }

      userId = created.user.id;
      console.log(`created: ${spec.email} (${userId})`);
    }

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        id: userId,
        full_name: spec.fullName,
        email: spec.email,
        role: spec.role,
        is_enabled: true,
      },
      { onConflict: "id" }
    );

    if (profileError) {
      throw new Error(`Failed to upsert profile for ${spec.email}: ${profileError.message}`);
    }

    if (spec.role === "mentor") {
      mentorUserId = userId;
    }
  }

  if (mentorUserId) {
    const { error: groupError } = await supabase
      .from("class_groups")
      .update({ mentor_id: mentorUserId })
      .is("mentor_id", null);

    if (groupError) {
      throw new Error(`Failed to assign demo class_groups mentor: ${groupError.message}`);
    }
  }

  console.log("Demo users seeded.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
