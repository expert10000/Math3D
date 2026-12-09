import { createRequire } from "node:module";
const { verifyNativeCgalToolchain } = createRequire(import.meta.url)("./native-cgal-toolchain.cjs");
try {
  const result = verifyNativeCgalToolchain({ triplet: process.argv[2] ?? "x64-windows" });
  console.log(`Native CGAL toolchain verified: ${result.recipeCommit}, ${result.triplet}, ${JSON.stringify(result.versions)}`);
} catch (error) {
  console.error(`Native CGAL toolchain rejected: ${error.message}`);
  process.exitCode = 1;
}
