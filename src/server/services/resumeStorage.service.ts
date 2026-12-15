import fs from "fs";
import os from "os";
import path from "path";
import { ENV } from "../config/env";

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function getResumeStorageRoot(): string {
  const configuredDir = process.env.RESUME_STORAGE_DIR?.trim();
  if (configuredDir) {
    return path.resolve(configuredDir);
  }
  const dbPath = (process.env.DATABASE_PATH || ENV.DATABASE_PATH || "").trim();
  if (!dbPath || dbPath === ":memory:") {
    return path.resolve(path.join(os.tmpdir(), `recruiter-ai-resumes-${process.pid}`));
  }
  return path.resolve(path.join(path.dirname(dbPath), "resume_storage"));
}

function assertSafeSegment(value: string, label: string): string {
  if (!SAFE_SEGMENT_RE.test(value)) {
    throw new Error(`Invalid storage ${label} identifier.`);
  }
  return value;
}

function assertSafeExtension(ext: string): string {
  const clean = ext.replace(/^\./, "").toLowerCase();
  if (!/^[a-z0-9]{1,8}$/.test(clean)) {
    throw new Error("Invalid file extension for private storage.");
  }
  return clean;
}

function resolveContainedPath(root: string, relativeKey: string): string {
  if (!relativeKey || relativeKey.includes("..") || path.isAbsolute(relativeKey)) {
    throw new Error("Unsafe storage key rejected.");
  }
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(resolvedRoot, relativeKey);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error("Storage path escaped sandbox boundary.");
  }
  return resolvedTarget;
}

export async function saveOriginalResumeFile(
  userId: string,
  resumeId: string,
  extension: string,
  buffer: Buffer
): Promise<string> {
  const safeUser = assertSafeSegment(userId, "userId");
  const safeResume = assertSafeSegment(resumeId, "resumeId");
  const safeExt = assertSafeExtension(extension);
  const storageKey = `${safeUser}/${safeResume}/original.${safeExt}`;
  const fullPath = resolveContainedPath(getResumeStorageRoot(), storageKey);

  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true, mode: 0o700 });
  const tempPath = `${fullPath}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tempPath, buffer, { mode: 0o600 });
  await fs.promises.rename(tempPath, fullPath);
  return storageKey;
}

export async function saveEditedResumeFile(
  userId: string,
  resumeId: string,
  extension: string,
  buffer: Buffer
): Promise<string> {
  const safeUser = assertSafeSegment(userId, "userId");
  const safeResume = assertSafeSegment(resumeId, "resumeId");
  const safeExt = assertSafeExtension(extension);
  const storageKey = `${safeUser}/${safeResume}/edited.${safeExt}`;
  const fullPath = resolveContainedPath(getResumeStorageRoot(), storageKey);

  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true, mode: 0o700 });
  const tempPath = `${fullPath}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tempPath, buffer, { mode: 0o600 });
  await fs.promises.rename(tempPath, fullPath);
  return storageKey;
}

export async function readPrivateResumeFile(userId: string, storageKey?: string | null): Promise<Buffer | null> {
  if (!storageKey) return null;
  const safeUser = assertSafeSegment(userId, "userId");
  if (!storageKey.startsWith(`${safeUser}/`)) {
    return null;
  }
  try {
    const fullPath = resolveContainedPath(getResumeStorageRoot(), storageKey);
    return await fs.promises.readFile(fullPath);
  } catch {
    return null;
  }
}

export async function hasPrivateResumeFile(userId: string, storageKey?: string | null): Promise<boolean> {
  if (!storageKey) return false;
  try {
    const safeUser = assertSafeSegment(userId, "userId");
    if (!storageKey.startsWith(`${safeUser}/`)) return false;
    const fullPath = resolveContainedPath(getResumeStorageRoot(), storageKey);
    const stat = await fs.promises.stat(fullPath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

export async function deletePrivateResumeDirectory(userId: string, resumeId: string): Promise<void> {
  try {
    const safeUser = assertSafeSegment(userId, "userId");
    const safeResume = assertSafeSegment(resumeId, "resumeId");
    const targetDir = resolveContainedPath(getResumeStorageRoot(), `${safeUser}/${safeResume}`);
    await fs.promises.rm(targetDir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup
  }
}

export async function deleteUserResumeStorage(userId: string): Promise<void> {
  try {
    const safeUser = assertSafeSegment(userId, "userId");
    const targetDir = resolveContainedPath(getResumeStorageRoot(), safeUser);
    await fs.promises.rm(targetDir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup
  }
}
