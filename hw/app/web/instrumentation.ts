export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  await (await import('./lib/db')).ensureSchema();
  if (!process.env.AI_MODE) return;

  const { startDispatcher } = await import('./dispatcher/index');
  startDispatcher();
}
