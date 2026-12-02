const fs = require('fs');
const path = require('path');

const serverCjsPath = path.join(__dirname, 'dist', 'server.cjs');
const indexHtmlPath = path.join(__dirname, 'dist', 'index.html');

const missingArtifacts = [serverCjsPath, indexHtmlPath]
  .filter((artifactPath) => !fs.existsSync(artifactPath) || !fs.statSync(artifactPath).isFile() || fs.statSync(artifactPath).size === 0);

if (missingArtifacts.length > 0) {
  console.error(
    '[Deploy Engine] Required production build artifact(s) are missing or empty:',
    missingArtifacts.map((artifactPath) => path.relative(__dirname, artifactPath)).join(', ')
  );
  console.error(
    '[Deploy Engine] Startup will not run a build. Check the Render build logs and redeploy after the build succeeds.'
  );
  process.exit(1);
}

console.log('[Deploy Engine] Production artifacts verified. Launching dist/server.cjs...');
require(serverCjsPath);
