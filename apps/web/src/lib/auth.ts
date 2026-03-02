import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import Resend from "next-auth/providers/resend";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "./db";
import {
  workspaces,
  users,
  accounts,
  sessions,
  verificationTokens,
} from "@queuekit/db";
import { eq } from "drizzle-orm";
import crypto from "crypto";

function generateApiKey(): string {
  return "qk_live_" + crypto.randomBytes(32).toString("hex");
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    GitHub({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    }),
    Resend({
      apiKey: process.env.RESEND_API_KEY!,
      from: "QueueKit <noreply@queuekit.threestack.io>",
    }),
  ],
  session: {
    strategy: "database",
  },
  callbacks: {
    async session({ session, user }) {
      // Attach userId to session
      session.user.id = user.id;

      // Attach workspaceId: look up user's workspace
      const dbUser = await db.query.users.findFirst({
        where: eq(users.id, user.id),
        columns: { workspaceId: true },
      });

      if (dbUser?.workspaceId) {
        session.user.workspaceId = dbUser.workspaceId;
      } else {
        // Auto-create workspace on first login
        const apiKey = generateApiKey();
        const apiKeyHash = crypto
          .createHash("sha256")
          .update(apiKey)
          .digest("hex");

        const [workspace] = await db
          .insert(workspaces)
          .values({
            name: `${session.user.name ?? session.user.email}'s Workspace`,
            apiKeyHash,
          })
          .returning({ id: workspaces.id });

        if (workspace) {
          await db
            .update(users)
            .set({ workspaceId: workspace.id })
            .where(eq(users.id, user.id));

          session.user.workspaceId = workspace.id;
          // NOTE: the raw API key is only shown once — in the onboarding flow
          // The hash is stored, never the raw key
        }
      }

      return session;
    },
  },
  pages: {
    signIn: "/auth/login",
    verifyRequest: "/auth/verify",
  },
});

// Extend NextAuth session types
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      workspaceId: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}
