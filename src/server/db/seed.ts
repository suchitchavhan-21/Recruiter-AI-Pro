import bcrypt from "bcryptjs";
import { insertUser, findUserByEmail, listAllUsers } from "./repository";
import { User } from "./schema";
import { ENV } from "../config/env";

/**
 * Seeds ONLY non-privileged synthetic development candidate data in non-production environments.
 * Never creates default administrator credentials or hardcoded admin passwords in production.
 * Initial Super Admin provisioning must use the controlled /api/bootstrap/super-admin flow.
 */
export async function runDatabaseSeed(options: { force?: boolean } = {}) {
  if (ENV.NODE_ENV === "production") {
    return;
  }

  const existingUsers = await listAllUsers({ limit: 1 });
  if (existingUsers.length > 0 && !options.force) {
    return;
  }

  const candidateEmail = "candidate@example.com";
  let candidate = await findUserByEmail(candidateEmail);
  if (!candidate) {
    const devPass = process.env.SEED_DEV_CANDIDATE_PASSWORD || "CandidatePass!Dev2026";
    const passwordHash = await bcrypt.hash(devPass, 10);

    candidate = {
      id: "u-dev-candidate-01",
      fullName: "Candidate Engineer",
      email: candidateEmail,
      phoneNumber: "+1 (555) 019-2834",
      passwordHash,
      profilePhoto: "/assets/avatar-candidate.svg",
      role: "candidate",
      provider: "local",
      emailVerified: true,
      accountStatus: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await insertUser(candidate);
    console.log(`[DB SEED] Seeded development candidate account: ${candidateEmail}`);
  }
}

// Direct execution when invoked via `tsx src/server/db/seed.ts`
if (process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  runDatabaseSeed({ force: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[DB SEED ERROR]:", err);
      process.exit(1);
    });
}
