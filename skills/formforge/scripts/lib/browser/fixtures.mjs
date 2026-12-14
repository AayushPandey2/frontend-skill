import os from "node:os";

export function captureEnvironmentMetadata(browserName = "chromium", browserVersion = "unknown") {
  return {
    os: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    nodeVersion: process.version,
    browserName,
    browserVersion,
    networkProfile: "loopback-local",
    timestamp: new Date().toISOString(),
  };
}
