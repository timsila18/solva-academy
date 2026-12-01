import { spawn } from "node:child_process";
import { open, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const address = "http://127.0.0.1:4318/health";
async function running() {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(1500) });
    const data = await response.json();
    if (data.application !== "solva-video-compressor")
      throw new Error("Port 4318 is being used by another application.");
    return data.ready === true;
  } catch (error) {
    if (error.message.includes("another application")) throw error;
    return false;
  }
}
try {
  if (!await running()) {
    await mkdir(join(root, ".local"), { recursive: true });
    const log = await open(join(root, ".local/compressor-service.log"), "a");
    const child = spawn(process.execPath, ["--env-file-if-exists=.env.local", "scripts/video-compressor/server.mjs"], {
      cwd: root, detached: true, windowsHide: true,
      stdio: ["ignore", log.fd, log.fd],
      env: { ...process.env, VIDEO_COMPRESSOR_PORT: "4318" },
    });
    let startError;
    child.on("error", error => { startError = error; });
    child.unref();
    await log.close();
    let ready = false;
    for (let i = 0; i < 40; i++) {
      if (startError) throw startError;
      if (await running()) { ready = true; break; }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (!ready) throw new Error("Could not start the compressor. Check .local/compressor-service.log.");
  }
  console.log("Compressor ready. Return to your Academy class and choose Compress original.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
