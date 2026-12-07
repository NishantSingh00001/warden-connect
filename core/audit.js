'use strict';
const { fetchRepoFiles } = require('./githubFetch');
const { scanSecrets } = require('./checks/secrets');
const { scanDataAccess } = require('./checks/dataAccess');
const { scanUploads } = require('./checks/uploads');
const { scanPaidFeatures } = require('./checks/paidFeatures');
const { scanAiEndpoints } = require('./checks/aiEndpoints');

/** Fetch a GitHub repo's files and run the same 5 checks Warden's CLI runs locally. */
async function auditRepo(target) {
  const { files, meta } = await fetchRepoFiles(target);
  const findings = [
    ...scanSecrets(files),
    ...scanDataAccess(files),
    ...scanUploads(files),
    ...scanPaidFeatures(files),
    ...scanAiEndpoints(files),
  ];
  return { findings, meta };
}

module.exports = { auditRepo };
