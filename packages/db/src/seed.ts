import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import postgres from "postgres";
import { randomBytes, scrypt } from "node:crypto";

const scryptConfig = {
  N: 16384,
  r: 16,
  p: 1,
  dkLen: 64,
};

function generateKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      scryptConfig.dkLen,
      {
        N: scryptConfig.N,
        r: scryptConfig.r,
        p: scryptConfig.p,
        maxmem: 128 * scryptConfig.N * scryptConfig.r * 2,
      },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await generateKey(password, salt);
  return `${salt}:${key.toString("hex")}`;
}

async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const [salt, key] = hash.split(":");
  if (!salt || !key) return false;
  const targetKey = await generateKey(password, salt);
  return targetKey.toString("hex") === key;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function seed() {
  console.log("🌱 Seeding GooOS database...");
  const databaseUrl = requireEnv("DATABASE_URL");
  const ownerPassword = requireEnv("OWNER_PASSWORD");
  const primaryAdminEmail = requireEnv("OWNER_EMAIL").toLowerCase();
  const demoPassword = requireEnv("DEMO_PASSWORD");
  const secondaryOwnerEmail = process.env.SECONDARY_OWNER_EMAIL?.trim().toLowerCase() || "";

  const sql = postgres(databaseUrl);

  try {
    // 1. Ensure workspace GOOCANAN exists
    let ws = await sql`SELECT * FROM workspaces WHERE slug = 'goocanan' OR id = 'ws_3817e3eb6c344c4da519' LIMIT 1`;
    let workspaceId = "ws_3817e3eb6c344c4da519";
    if (ws.length === 0) {
      const inserted = await sql`
        INSERT INTO workspaces (id, name, slug, plan, timezone, language, created_at, updated_at)
        VALUES (${workspaceId}, 'GOOCANAN', 'goocanan', 'free', 'Asia/Jakarta', 'id-ID', NOW(), NOW())
        RETURNING *
      `;
      const newWs = inserted[0];
      console.log(`  ✅ Workspace created: ${newWs?.name ?? "GOOCANAN"} (${newWs?.id ?? workspaceId})`);
    } else {
      const existingWs = ws[0];
      workspaceId = existingWs?.id ?? workspaceId;
      console.log(`  ✅ Existing Workspace: ${existingWs?.name ?? "GOOCANAN"} (${workspaceId})`);
    }

    // Owner credentials hash using Better Auth's scrypt specification
    const ownerPasswordHash = await hashPassword(ownerPassword);
    const validOwner = await verifyPassword(ownerPasswordHash, ownerPassword);
    if (!validOwner) {
      throw new Error("Failed to verify owner password hash!");
    }

    // 2. Ensure Primary Owner User exists (from OWNER_EMAIL)
    const primaryAdminId = "usr_admin_goocanan_owner";
    let admin = await sql`SELECT * FROM users WHERE email = ${primaryAdminEmail} LIMIT 1`;
    if (admin.length === 0) {
      await sql`
        INSERT INTO users (id, name, email, email_verified, title, active, created_at, updated_at)
        VALUES (${primaryAdminId}, 'Owner Goocanan', ${primaryAdminEmail}, true, 'Owner & Administrator', true, NOW(), NOW())
      `;
      console.log(`  ✅ Primary Owner User created: Owner Goocanan (${primaryAdminEmail})`);
    } else {
      await sql`
        UPDATE users 
        SET name = 'Owner Goocanan', email_verified = true, title = 'Owner & Administrator', active = true, updated_at = NOW()
        WHERE email = ${primaryAdminEmail}
      `;
      console.log(`  ✅ Existing Primary Owner User verified: ${primaryAdminEmail}`);
    }

    // Ensure credential account for primary owner
    const existingAdminAcc = await sql`SELECT * FROM accounts WHERE user_id = ${primaryAdminId} AND provider_id = 'credential'`;
    if (existingAdminAcc.length === 0) {
      await sql`
        INSERT INTO accounts (id, user_id, account_id, provider_id, password, created_at, updated_at)
        VALUES ('acc_usr_admin_goocanan_owner', ${primaryAdminId}, ${primaryAdminId}, 'credential', ${ownerPasswordHash}, NOW(), NOW())
      `;
      console.log("  ✅ Primary Owner credential record created");
    } else {
      await sql`
        UPDATE accounts 
        SET password = ${ownerPasswordHash}, updated_at = NOW()
        WHERE user_id = ${primaryAdminId} AND provider_id = 'credential'
      `;
      console.log("  ✅ Primary Owner credential verified");
    }

    // Link primary admin as owner
    await sql`
      INSERT INTO workspace_members (workspace_id, user_id, role, joined_at)
      VALUES (${workspaceId}, ${primaryAdminId}, 'owner', NOW())
      ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'owner'
    `;

    // 3. Optionally ensure Secondary Owner User exists (from SECONDARY_OWNER_EMAIL)
    if (secondaryOwnerEmail) {
      let secondary = await sql`SELECT * FROM users WHERE email = ${secondaryOwnerEmail} LIMIT 1`;
      let secondaryId = "usr_secondary_goocanan_owner";
      if (secondary.length === 0) {
        await sql`
          INSERT INTO users (id, name, email, email_verified, title, active, created_at, updated_at)
          VALUES (${secondaryId}, 'Secondary Owner', ${secondaryOwnerEmail}, true, 'Founder & Owner', true, NOW(), NOW())
        `;
        console.log(`  ✅ Secondary Owner created: ${secondaryOwnerEmail}`);
      } else {
        const existingSecondary = secondary[0];
        secondaryId = existingSecondary?.id ?? secondaryId;
        await sql`
          UPDATE users 
          SET email_verified = true, title = 'Founder & Owner', active = true, updated_at = NOW()
          WHERE id = ${secondaryId}
        `;
        console.log(`  ✅ Existing Secondary Owner verified: ${existingSecondary?.email ?? secondaryOwnerEmail}`);
      }

      const existingSecondaryAcc = await sql`SELECT * FROM accounts WHERE user_id = ${secondaryId} AND provider_id = 'credential'`;
      if (existingSecondaryAcc.length === 0) {
        await sql`
          INSERT INTO accounts (id, user_id, account_id, provider_id, password, created_at, updated_at)
          VALUES ('acc_secondary_goocanan_key', ${secondaryId}, ${secondaryId}, 'credential', ${ownerPasswordHash}, NOW(), NOW())
        `;
        console.log("  ✅ Secondary Owner credential record created");
      } else {
        await sql`
          UPDATE accounts 
          SET password = ${ownerPasswordHash}, updated_at = NOW()
          WHERE user_id = ${secondaryId} AND provider_id = 'credential'
        `;
        console.log("  ✅ Secondary Owner credential verified");
      }

      await sql`
        INSERT INTO workspace_members (workspace_id, user_id, role, joined_at)
        VALUES (${workspaceId}, ${secondaryId}, 'owner', NOW())
        ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'owner'
      `;
    }

    // 4. Ensure Demo User (Read-Only) exists
    let demo = await sql`SELECT * FROM users WHERE email = 'demo@goocanan.com' LIMIT 1`;
    let demoId = "MaE2yRuQ8AlmZrFbXzXeNXqVX0QGUAoL";
    if (demo.length === 0) {
      const inserted = await sql`
        INSERT INTO users (id, name, email, email_verified, title, active, created_at, updated_at)
        VALUES (${demoId}, 'Demo Account (Read Only)', 'demo@goocanan.com', true, 'demo_readonly', true, NOW(), NOW())
        RETURNING *
      `;
      const newDemo = inserted[0];
      console.log(`  ✅ Demo User created: ${newDemo?.name ?? "Demo"} (${newDemo?.email ?? "demo@goocanan.com"})`);
    } else {
      const existingDemo = demo[0];
      demoId = existingDemo?.id ?? demoId;
      await sql`UPDATE users SET title = 'demo_readonly' WHERE id = ${demoId}`;
      console.log(`  ✅ Existing Demo User updated: ${existingDemo?.name ?? "Demo"} (${existingDemo?.email ?? "demo@goocanan.com"})`);
    }

    // Ensure Demo Password Account exists (from DEMO_PASSWORD)
    const demoPasswordHash = await hashPassword(demoPassword);
    const validDemo = await verifyPassword(demoPasswordHash, demoPassword);
    if (!validDemo) {
      throw new Error("Failed to verify demo password hash!");
    }
    const existingDemoAcc = await sql`SELECT * FROM accounts WHERE user_id = ${demoId} AND provider_id = 'credential'`;
    if (existingDemoAcc.length === 0) {
      await sql`
        INSERT INTO accounts (id, user_id, account_id, provider_id, password, created_at, updated_at)
        VALUES ('acc_demo_goocanan_key', ${demoId}, ${demoId}, 'credential', ${demoPasswordHash}, NOW(), NOW())
      `;
      console.log("  ✅ Demo Account credential record created");
    } else {
      await sql`
        UPDATE accounts 
        SET password = ${demoPasswordHash}, updated_at = NOW()
        WHERE user_id = ${demoId} AND provider_id = 'credential'
      `;
      console.log("  ✅ Demo Account credential verified");
    }

    // Ensure separate isolated Demo Workspace exists
    const demoWsId = "ws_demo_preview_sample";
    let demoWs = await sql`SELECT * FROM workspaces WHERE id = ${demoWsId} LIMIT 1`;
    if (demoWs.length === 0) {
      await sql`
        INSERT INTO workspaces (id, name, slug, plan, timezone, language, created_at, updated_at)
        VALUES (${demoWsId}, 'Workspace Demo (Sample)', 'demo-studio', 'free', 'Asia/Jakarta', 'id-ID', NOW(), NOW())
        ON CONFLICT (id) DO NOTHING
      `;
      console.log(`  ✅ Demo Workspace created: Workspace Demo (${demoWsId})`);
    }

    // Disconnect demo user from the real Owner workspace to protect confidential data
    await sql`
      DELETE FROM workspace_members 
      WHERE user_id = ${demoId} AND workspace_id = ${workspaceId}
    `;

    // Link demo user strictly to the isolated Demo Workspace
    await sql`
      INSERT INTO workspace_members (workspace_id, user_id, role, joined_at)
      VALUES (${demoWsId}, ${demoId}, 'client', NOW())
      ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = 'client'
    `;
    console.log(`  ✅ Linked Demo User strictly to isolated Demo Workspace (${demoWsId})`);

    console.log("\n✅ Seed complete!");
  } finally {
    await sql.end();
  }
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
