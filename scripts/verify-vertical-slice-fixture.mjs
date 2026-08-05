import { isInvokedDirectly, verifyVerticalSliceFixture } from './vertical-slice-fixture.mjs';

if (isInvokedDirectly(import.meta.url)) {
  try {
    const result = await verifyVerticalSliceFixture();
    console.log(
      `Notification-preferences fixture verified: ${result.fileCount} files (${result.fixtureRevision}).`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
