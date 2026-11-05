import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@mis/ui"],
  outputFileTracingRoot: path.join(__dirname, "../../"),
};

export default nextConfig;
