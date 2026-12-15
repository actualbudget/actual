// The environment for the processes the compatibility test starts. The
// variables vitest sets are dropped, because the releases and the sync server
// must run the way they do in production (NODE_ENV=test changes both).
export function cleanEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) =>
        name !== 'NODE_ENV' && name !== 'TEST' && !name.startsWith('VITEST'),
    ),
  );
}
