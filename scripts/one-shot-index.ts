import "dotenv/config";
import { diffAndIndex } from "../lib/index";

(async () => {
  const start = Date.now();
  const r = await diffAndIndex();
  console.log(`DIFF: ${JSON.stringify(r)} in ${Date.now() - start}ms`);
})();
