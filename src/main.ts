import { startFilters } from './filters';
import { startLargeMap } from './largeMap';
import { followOldLink } from './links';
import { startReport } from './report';
import { startDownload } from './version';

// Each part on its own, so that one that fails leaves the others working.
const start = (part: () => void, failed?: () => void) => {
  try {
    part();
  } catch (err) {
    console.error(err);
    failed?.();
  }
};
start(followOldLink);
start(startFilters, () => document.documentElement.classList.remove('js')); // then every group shows
start(startLargeMap);
start(startDownload);
start(startReport);
