import { spawn } from "child_process";

export function fetch(args, log = true) {
  return new Promise((resolve) => {
    const proc = spawn("node", args, { cwd: "bin" });
    if (log) {
      proc.stderr.on("data", (data) => console.log(`stderr: ${data.toString().trim()}`));
      proc.stdout.on("data", (data) => console.log(data.toString().trim()));
    }
    proc.on("close", resolve);
  })
}