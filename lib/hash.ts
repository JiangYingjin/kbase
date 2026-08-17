import { createHash } from "node:crypto";

export function sha1(input: Buffer | string): string {
  return createHash("sha1").update(input).digest("hex");
}

export function sha1Path(relPath: string): string {
  return sha1(relPath).slice(0, 16);
}
