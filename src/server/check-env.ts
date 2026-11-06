// Runs once at server start so a broken configuration stops the app right away.
try {
  await import("@/lib/env");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

export {};
