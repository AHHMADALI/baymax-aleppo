export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    try {
      const { seedIfEmpty } = await import("./lib/seed");
      await seedIfEmpty();
    } catch (e) {
      console.error("[seed] failed:", e);
    }
  }
}
