import { generateVerticalSliceManifest, isInvokedDirectly } from './vertical-slice-fixture.mjs';

if (isInvokedDirectly(import.meta.url)) {
  try {
    const result = await generateVerticalSliceManifest();
    console.log(
      `Generated ${result.fileCount} notification-preferences fixture hashes (${result.fixtureRevision}).`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
