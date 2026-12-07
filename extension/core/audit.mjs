import { fetchRepoFiles } from './githubFetch.mjs';
import { scanSecrets } from './checks/secrets.mjs';
import { scanDataAccess } from './checks/dataAccess.mjs';
import { scanUploads } from './checks/uploads.mjs';
import { scanPaidFeatures } from './checks/paidFeatures.mjs';
import { scanAiEndpoints } from './checks/aiEndpoints.mjs';

async function auditRepo(target, onProgress) {
  const { files, meta } = await fetchRepoFiles(target, onProgress);
  const findings = [
    ...scanSecrets(files),
    ...scanDataAccess(files),
    ...scanUploads(files),
    ...scanPaidFeatures(files),
    ...scanAiEndpoints(files),
  ];
  return { findings, meta };
}

export { auditRepo };
