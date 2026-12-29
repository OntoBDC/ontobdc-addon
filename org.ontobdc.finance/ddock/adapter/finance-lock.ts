/** The writes that are running, by the thing each one writes. */
const running = new Set<string>();

/** Runs the work unless the same thing is being written: it is not written twice at once. */
export async function exclusively<Result>(machine: string, subject: string, work: () => Promise<Result>): Promise<Result> {
  const key = `${machine}:${subject}`;
  if (running.has(key)) throw new Error(`This is already being saved: ${subject}.`);
  running.add(key);
  try {
    return await work();
  } finally {
    running.delete(key);
  }
}
