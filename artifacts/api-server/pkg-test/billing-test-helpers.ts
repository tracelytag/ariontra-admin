/** Small wrappers so the billing test can call the billing code without emails. */
export { computeStatement, addMonth, thisMonthIST, monthBounds, todayIST } from "../src/lib/pkg-billing.js";
import { finalizeMonth } from "../src/lib/pkg-billing-jobs.js";
export const finalizeMonthForTest = (companyId: number, m: string) => finalizeMonth(companyId, m, { email: false, by: "test" });
